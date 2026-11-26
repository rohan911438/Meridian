// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title UsEquityCalendar
/// @notice Pure date math for the US equity trading day: UTC timestamp -> New York local time, with US daylight
///         saving rules (second Sunday of March 02:00 to first Sunday of November 02:00, local).
/// @dev Civil-date conversion is Howard Hinnant's days_from_civil / civil_from_days, valid for all dates after 1970.
library UsEquityCalendar {
    uint256 internal constant DAY = 1 days;
    uint256 internal constant EST = 5 hours;
    uint256 internal constant EDT = 4 hours;

    /// @notice (year, month, day) for a count of days since 1970-01-01.
    function civilFromDays(uint256 z) internal pure returns (uint256 y, uint256 m, uint256 d) {
        z += 719_468;
        uint256 era = z / 146_097;
        uint256 doe = z - era * 146_097;
        uint256 yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
        y = yoe + era * 400;
        uint256 doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        uint256 mp = (5 * doy + 2) / 153;
        d = doy - (153 * mp + 2) / 5 + 1;
        m = mp < 10 ? mp + 3 : mp - 9;
        if (m <= 2) y += 1;
    }

    /// @notice Days since 1970-01-01 for a civil date.
    function daysFromCivil(uint256 y, uint256 m, uint256 d) internal pure returns (uint256) {
        if (m <= 2) y -= 1;
        uint256 era = y / 400;
        uint256 yoe = y - era * 400;
        uint256 doy = (153 * (m > 2 ? m - 3 : m + 9) + 2) / 5 + d - 1;
        uint256 doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
        return era * 146_097 + doe - 719_468;
    }

    /// @notice 0 = Sunday ... 6 = Saturday.
    function weekday(uint256 dayIndex) internal pure returns (uint256) {
        return (dayIndex + 4) % 7;
    }

    /// @notice Day index of the `n`-th Sunday of `month` in `year`.
    function nthSunday(uint256 year, uint256 month, uint256 n) internal pure returns (uint256) {
        uint256 first = daysFromCivil(year, month, 1);
        uint256 toSunday = (7 - weekday(first)) % 7;
        return first + toSunday + 7 * (n - 1);
    }

    /// @notice True when New York is on daylight time at UTC timestamp `ts`.
    function isDst(uint256 ts) internal pure returns (bool) {
        (uint256 y,,) = civilFromDays(ts / DAY);
        uint256 start = nthSunday(y, 3, 2) * DAY + 2 hours + EST; // 02:00 EST
        uint256 end = nthSunday(y, 11, 1) * DAY + 2 hours + EDT; // 02:00 EDT
        return ts >= start && ts < end;
    }

    /// @notice New York UTC offset (seconds behind UTC) at `ts`.
    function nyOffset(uint256 ts) internal pure returns (uint256) {
        return isDst(ts) ? EDT : EST;
    }

    /// @notice New York local day index and minute-of-day at UTC timestamp `ts`.
    function nyLocal(uint256 ts) internal pure returns (uint256 dayIndex, uint256 minuteOfDay) {
        uint256 local = ts - nyOffset(ts);
        dayIndex = local / DAY;
        minuteOfDay = (local % DAY) / 60;
    }

    /// @notice UTC timestamp of New York local `minuteOfDay` on local day `dayIndex`.
    function nyToUtc(uint256 dayIndex, uint256 minuteOfDay) internal pure returns (uint256) {
        uint256 local = dayIndex * DAY + minuteOfDay * 60;
        // The offset is evaluated at the approximate UTC instant; trading hours never straddle the 02:00 switch.
        return local + nyOffset(local + EST);
    }
}
