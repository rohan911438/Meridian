// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {IOracleAdapter} from "../interfaces/IOracleAdapter.sol";
import {UsEquityCalendar as Cal} from "./UsEquityCalendar.sol";

/// @title EquitySessionOracle
/// @notice Session-aware price layer for tokenized US stocks. It wraps a raw feed and decides *on-chain*, from
///         `block.timestamp`, whether the NYSE is in its regular session. Nobody can tell the pool the market is
///         open when it is not.
///
///         Off-hours, it widens the confidence band by gap risk: uncertainty that grows with the square root of
///         the time since the last regular close. A Friday-night trade pays a little more than a Tuesday-night one,
///         and Monday's pre-market pays the most, because that is when the most unpriced news has piled up.
///
///         Two keeper levers can only make trading *safer*: an earnings window (extra confidence for a set time)
///         and a corporate-action freeze (confidence = 100%, so the pool rejects every swap until the feed resumes).
/// @dev Non-equity tokens (e.g. USDC) pass through unchanged.
contract EquitySessionOracle is IOracleAdapter, AccessControl {
    using Math for uint256;

    bytes32 public constant KEEPER_ROLE = keccak256("KEEPER_ROLE");
    uint256 internal constant BPS = 10_000;

    uint16 public constant MAX_GAP_CONF_PER_SQRT_HOUR_BPS = 50;
    uint16 public constant MAX_GAP_CONF_BPS = 500;
    uint16 public constant MAX_EVENT_CONF_BPS = 500;
    uint64 public constant MAX_EVENT_LENGTH = 3 days;

    /// @notice Regular-session minutes, New York time.
    uint256 public constant PRE_OPEN_MIN = 4 * 60; // 04:00
    uint256 public constant OPEN_MIN = 9 * 60 + 30; // 09:30
    uint256 public constant CLOSE_MIN = 16 * 60; // 16:00
    uint256 public constant EARLY_CLOSE_MIN = 13 * 60; // 13:00
    uint256 public constant POST_CLOSE_MIN = 20 * 60; // 20:00

    enum Session {
        Closed, // weekend, holiday, or the Friday-night gap
        PreMarket,
        Regular,
        AfterHours,
        Overnight
    }

    enum DayStatus {
        Normal,
        Holiday,
        EarlyClose
    }

    struct Equity {
        bool listed;
        bool frozen;
        uint16 eventConfBps;
        uint64 eventStart;
        uint64 eventEnd;
    }

    IOracleAdapter public immutable source;

    uint16 public gapConfPerSqrtHourBps;
    uint16 public maxGapConfBps;

    mapping(address => Equity) public equities;
    /// @notice NYSE exceptions keyed by New York local day index (days since 1970-01-01).
    mapping(uint256 => DayStatus) public dayStatus;

    event EquityListed(address indexed token, bool listed);
    event GapParamsUpdated(uint16 perSqrtHourBps, uint16 maxBps);
    event DayStatusSet(uint256 indexed dayIndex, DayStatus status);
    event Frozen(address indexed token, bool frozen, string reason);
    event EventWindowSet(address indexed token, uint64 start, uint64 end, uint16 confBps, string label);

    error OutOfBounds(string field);
    error NotListed(address token);
    error LengthMismatch();

    constructor(IOracleAdapter source_, address admin, address keeper, uint16 gapPerSqrtHourBps, uint16 maxGapBps) {
        source = source_;
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(KEEPER_ROLE, keeper);
        _setGap(gapPerSqrtHourBps, maxGapBps);
    }

    // ---------------------------------------------------------------------
    // IOracleAdapter
    // ---------------------------------------------------------------------

    /// @inheritdoc IOracleAdapter
    function getPrice(address token) external view returns (PriceData memory d) {
        d = source.getPrice(token);
        Equity memory e = equities[token];
        if (!e.listed) return d;

        d.marketOpen = session(block.timestamp) == Session.Regular;
        uint256 extra = e.frozen ? BPS : riskConfBps(token, block.timestamp);
        uint256 conf = d.conf + d.price.mulDiv(extra, BPS, Math.Rounding.Ceil);
        d.conf = conf > d.price ? d.price : conf;
    }

    /// @inheritdoc IOracleAdapter
    function isSupported(address token) external view returns (bool) {
        return source.isSupported(token);
    }

    // ---------------------------------------------------------------------
    // Session logic
    // ---------------------------------------------------------------------

    /// @notice NYSE session at UTC timestamp `ts`.
    function session(uint256 ts) public view returns (Session) {
        (uint256 day, uint256 minute) = Cal.nyLocal(ts);
        if (!isTradingDay(day)) {
            // Sunday 20:00 opens the overnight session ahead of a Monday trading day.
            if (Cal.weekday(day) == 0 && minute >= POST_CLOSE_MIN && isTradingDay(day + 1)) return Session.Overnight;
            return Session.Closed;
        }
        uint256 close = closeMinute(day);
        if (minute >= OPEN_MIN && minute < close) return Session.Regular;
        if (minute >= PRE_OPEN_MIN && minute < OPEN_MIN) return Session.PreMarket;
        if (minute >= close && minute < POST_CLOSE_MIN) return Session.AfterHours;
        // Overnight runs Sunday 20:00 to Friday 04:00; Friday night through Sunday is the weekend gap.
        if (minute >= POST_CLOSE_MIN && Cal.weekday(day) == 5) return Session.Closed;
        return Session.Overnight;
    }

    /// @notice True for a weekday that is not an NYSE holiday (New York local day index).
    function isTradingDay(uint256 dayIndex) public view returns (bool) {
        uint256 wd = Cal.weekday(dayIndex);
        return wd >= 1 && wd <= 5 && dayStatus[dayIndex] != DayStatus.Holiday;
    }

    /// @notice Regular-session close minute (New York) for a trading day.
    function closeMinute(uint256 dayIndex) public view returns (uint256) {
        return dayStatus[dayIndex] == DayStatus.EarlyClose ? EARLY_CLOSE_MIN : CLOSE_MIN;
    }

    /// @notice UTC timestamp of the most recent regular-session close at or before `ts` (0 if none in 14 days).
    function lastClose(uint256 ts) public view returns (uint256) {
        (uint256 day,) = Cal.nyLocal(ts);
        for (uint256 i; i < 14 && i <= day; ++i) {
            uint256 d = day - i;
            if (!isTradingDay(d)) continue;
            uint256 c = Cal.nyToUtc(d, closeMinute(d));
            if (c <= ts) return c;
        }
        return 0;
    }

    /// @notice UTC timestamp of the next regular-session open strictly after `ts` (0 if none in 14 days).
    function nextOpen(uint256 ts) public view returns (uint256) {
        (uint256 day,) = Cal.nyLocal(ts);
        for (uint256 i; i < 14; ++i) {
            uint256 d = day + i;
            if (!isTradingDay(d)) continue;
            uint256 o = Cal.nyToUtc(d, OPEN_MIN);
            if (o > ts) return o;
        }
        return 0;
    }

    /// @notice Gap-risk confidence in bps: 0 in the regular session, else perSqrtHour * sqrt(hours since close).
    function gapConfBps(uint256 ts) public view returns (uint256) {
        if (session(ts) == Session.Regular) return 0;
        uint256 lc = lastClose(ts);
        if (lc == 0) return maxGapConfBps;
        // sqrt(hours) with two decimals: sqrt(seconds * 1e4 / 3600) / 100
        uint256 sqrtHours100 = Math.sqrt(((ts - lc) * 1e4) / 1 hours);
        uint256 bps = (uint256(gapConfPerSqrtHourBps) * sqrtHours100) / 100;
        return bps > maxGapConfBps ? maxGapConfBps : bps;
    }

    /// @notice Total extra confidence (bps) applied to `token` at `ts`: gap risk plus any active event window.
    function riskConfBps(address token, uint256 ts) public view returns (uint256 bps) {
        bps = gapConfBps(ts);
        Equity memory e = equities[token];
        if (ts >= e.eventStart && ts < e.eventEnd) bps += e.eventConfBps;
    }

    /// @notice Everything a UI needs to explain an equity's pricing right now.
    function marketStatus(address token)
        external
        view
        returns (
            Session s,
            uint256 lastCloseAt,
            uint256 nextOpenAt,
            uint256 gapBps,
            uint256 eventBps,
            bool frozen
        )
    {
        uint256 ts = block.timestamp;
        s = session(ts);
        lastCloseAt = lastClose(ts);
        nextOpenAt = nextOpen(ts);
        gapBps = gapConfBps(ts);
        Equity memory e = equities[token];
        eventBps = (ts >= e.eventStart && ts < e.eventEnd) ? e.eventConfBps : 0;
        frozen = e.frozen;
    }

    // ---------------------------------------------------------------------
    // Keeper: levers that can only make trading safer
    // ---------------------------------------------------------------------

    /// @notice Freeze or unfreeze an equity, e.g. while a corporate action pauses its reference feed.
    function setFrozen(address token, bool frozen, string calldata reason) external onlyRole(KEEPER_ROLE) {
        if (!equities[token].listed) revert NotListed(token);
        equities[token].frozen = frozen;
        emit Frozen(token, frozen, reason);
    }

    /// @notice Add extra confidence for a window, e.g. around an earnings release.
    function setEventWindow(address token, uint64 start, uint64 end, uint16 confBps, string calldata label)
        external
        onlyRole(KEEPER_ROLE)
    {
        if (!equities[token].listed) revert NotListed(token);
        if (confBps > MAX_EVENT_CONF_BPS) revert OutOfBounds("confBps");
        if (end < start || end - start > MAX_EVENT_LENGTH) revert OutOfBounds("window");
        Equity storage e = equities[token];
        e.eventStart = start;
        e.eventEnd = end;
        e.eventConfBps = confBps;
        emit EventWindowSet(token, start, end, confBps, label);
    }

    // ---------------------------------------------------------------------
    // Admin
    // ---------------------------------------------------------------------

    function listEquity(address token, bool listed) external onlyRole(DEFAULT_ADMIN_ROLE) {
        equities[token].listed = listed;
        emit EquityListed(token, listed);
    }

    function setGapParams(uint16 perSqrtHourBps, uint16 maxBps) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _setGap(perSqrtHourBps, maxBps);
    }

    /// @notice Set NYSE holidays / early closes by New York local day index.
    function setDayStatus(uint256[] calldata dayIndexes, DayStatus[] calldata statuses)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
    {
        if (dayIndexes.length != statuses.length) revert LengthMismatch();
        for (uint256 i; i < dayIndexes.length; ++i) {
            dayStatus[dayIndexes[i]] = statuses[i];
            emit DayStatusSet(dayIndexes[i], statuses[i]);
        }
    }

    function _setGap(uint16 perSqrtHourBps, uint16 maxBps) internal {
        if (perSqrtHourBps > MAX_GAP_CONF_PER_SQRT_HOUR_BPS) revert OutOfBounds("perSqrtHourBps");
        if (maxBps > MAX_GAP_CONF_BPS) revert OutOfBounds("maxBps");
        gapConfPerSqrtHourBps = perSqrtHourBps;
        maxGapConfBps = maxBps;
        emit GapParamsUpdated(perSqrtHourBps, maxBps);
    }
}
