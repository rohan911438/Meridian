// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {TestStable} from "../src/tokens/TestStable.sol";
import {ManualOracleAdapter} from "../src/oracle/ManualOracleAdapter.sol";
import {EquitySessionOracle} from "../src/oracle/EquitySessionOracle.sol";
import {UsEquityCalendar as Cal} from "../src/oracle/UsEquityCalendar.sol";
import {IOracleAdapter} from "../src/interfaces/IOracleAdapter.sol";
import {RiskConfig} from "../src/RiskConfig.sol";
import {MeridianPool} from "../src/MeridianPool.sol";
import {RiskDefaults} from "../script/RiskDefaults.sol";

contract CalendarHarness {
    function civil(uint256 d) external pure returns (uint256, uint256, uint256) {
        return Cal.civilFromDays(d);
    }

    function days_(uint256 y, uint256 m, uint256 d) external pure returns (uint256) {
        return Cal.daysFromCivil(y, m, d);
    }

    function dst(uint256 ts) external pure returns (bool) {
        return Cal.isDst(ts);
    }
}

contract EquitySessionOracleTest is Test {
    CalendarHarness cal;
    TestStable usdc;
    TestStable stock;
    ManualOracleAdapter raw;
    EquitySessionOracle eq;
    RiskConfig risk;
    MeridianPool pool;

    address admin = makeAddr("admin");
    address keeper = makeAddr("keeper");
    address trader = makeAddr("trader");

    uint256 constant PRICE = 381.825e18;
    EquitySessionOracle.Session constant CLOSED = EquitySessionOracle.Session.Closed;
    EquitySessionOracle.Session constant PRE = EquitySessionOracle.Session.PreMarket;
    EquitySessionOracle.Session constant REGULAR = EquitySessionOracle.Session.Regular;
    EquitySessionOracle.Session constant AFTER = EquitySessionOracle.Session.AfterHours;
    EquitySessionOracle.Session constant OVERNIGHT = EquitySessionOracle.Session.Overnight;

    function _ts(uint256 y, uint256 m, uint256 d, uint256 hh, uint256 mm) internal view returns (uint256) {
        return cal.days_(y, m, d) * 1 days + hh * 1 hours + mm * 1 minutes; // UTC
    }

    function _day(uint256 y, uint256 m, uint256 d) internal view returns (uint256) {
        return cal.days_(y, m, d);
    }

    function setUp() public {
        cal = new CalendarHarness();
        vm.warp(_ts(2026, 11, 24, 15, 0)); // Tue 10:00 New York
        usdc = new TestStable("Meridian Test USDC", "mUSDC", 6, 10_000);
        stock = new TestStable("Meridian Testnet TSLA", "mTSLA", 8, 0);
        raw = new ManualOracleAdapter(admin, keeper);
        eq = new EquitySessionOracle(raw, admin, keeper, 8, 150);
        risk = new RiskConfig(admin, admin, admin);
        pool = new MeridianPool(usdc, eq, risk);

        uint256[] memory dayList = new uint256[](2);
        EquitySessionOracle.DayStatus[] memory st = new EquitySessionOracle.DayStatus[](2);
        dayList[0] = _day(2026, 11, 26);
        st[0] = EquitySessionOracle.DayStatus.Holiday; // Thanksgiving
        dayList[1] = _day(2026, 11, 27);
        st[1] = EquitySessionOracle.DayStatus.EarlyClose;

        vm.startPrank(admin);
        raw.setPeg(address(usdc), 1e18);
        eq.listEquity(address(stock), true);
        eq.setDayStatus(dayList, st);
        RiskConfig.AssetConfig memory cu = RiskDefaults.stockDeskUsdc();
        cu.targetWeightBps = 5000;
        risk.setAssetConfig(address(usdc), cu);
        risk.setAssetConfig(address(stock), RiskDefaults.stock(5000));
        vm.stopPrank();

        vm.prank(keeper);
        raw.setPrice(address(stock), PRICE, PRICE / 10_000);

        usdc.mint(address(this), 50_000e6);
        usdc.approve(address(pool), type(uint256).max);
        pool.deposit(50_000e6, address(this));
        stock.mint(address(pool), (50_000e18 * 1e8) / PRICE);

        usdc.mint(trader, 5_000e6);
        vm.prank(trader);
        usdc.approve(address(pool), type(uint256).max);
    }

    function _refresh() internal {
        vm.prank(keeper);
        raw.setPrice(address(stock), PRICE, PRICE / 10_000);
    }

    // ---------------------------------------------------------------- calendar

    function test_civilRoundTrip() public view {
        uint256 d = _day(2026, 11, 26);
        (uint256 y, uint256 m, uint256 dd) = cal.civil(d);
        assertEq(y, 2026);
        assertEq(m, 11);
        assertEq(dd, 26);
        assertEq(_day(1970, 1, 1), 0);
        assertEq(_day(2000, 3, 1), 11_017);
    }

    function testFuzz_civilRoundTrip(uint32 d) public view {
        uint256 day = uint256(d) % 100_000;
        (uint256 y, uint256 m, uint256 dd) = cal.civil(day);
        assertEq(cal.days_(y, m, dd), day);
    }

    function test_dstBoundaries2026() public view {
        // DST starts Sun 2026-03-08 07:00 UTC, ends Sun 2026-11-01 06:00 UTC
        assertFalse(cal.dst(_ts(2026, 3, 8, 6, 59)));
        assertTrue(cal.dst(_ts(2026, 3, 8, 7, 0)));
        assertTrue(cal.dst(_ts(2026, 11, 1, 5, 59)));
        assertFalse(cal.dst(_ts(2026, 11, 1, 6, 0)));
    }

    // ---------------------------------------------------------------- sessions

    function test_sessionsOnANormalWinterDay() public view {
        assertEq(uint8(eq.session(_ts(2026, 11, 24, 8, 59))), uint8(OVERNIGHT)); // 03:59 NY
        assertEq(uint8(eq.session(_ts(2026, 11, 24, 9, 0))), uint8(PRE)); // 04:00
        assertEq(uint8(eq.session(_ts(2026, 11, 24, 14, 29))), uint8(PRE)); // 09:29
        assertEq(uint8(eq.session(_ts(2026, 11, 24, 14, 30))), uint8(REGULAR)); // 09:30
        assertEq(uint8(eq.session(_ts(2026, 11, 24, 20, 59))), uint8(REGULAR)); // 15:59
        assertEq(uint8(eq.session(_ts(2026, 11, 24, 21, 0))), uint8(AFTER)); // 16:00
        assertEq(uint8(eq.session(_ts(2026, 11, 25, 1, 0))), uint8(OVERNIGHT)); // 20:00
    }

    function test_summerSessionUsesDaylightTime() public view {
        assertEq(uint8(eq.session(_ts(2026, 7, 7, 13, 29))), uint8(PRE)); // 09:29 EDT
        assertEq(uint8(eq.session(_ts(2026, 7, 7, 13, 30))), uint8(REGULAR)); // 09:30 EDT
        assertEq(uint8(eq.session(_ts(2026, 7, 7, 20, 0))), uint8(AFTER)); // 16:00 EDT
    }

    function test_holidayAndEarlyClose() public view {
        assertEq(uint8(eq.session(_ts(2026, 11, 26, 16, 0))), uint8(CLOSED)); // Thanksgiving 11:00
        assertEq(uint8(eq.session(_ts(2026, 11, 27, 17, 59))), uint8(REGULAR)); // Fri 12:59
        assertEq(uint8(eq.session(_ts(2026, 11, 27, 18, 0))), uint8(AFTER)); // Fri 13:00 early close
    }

    function test_weekendGap() public view {
        assertEq(uint8(eq.session(_ts(2026, 11, 28, 2, 0))), uint8(CLOSED)); // Fri 21:00
        assertEq(uint8(eq.session(_ts(2026, 11, 28, 16, 0))), uint8(CLOSED)); // Sat
        assertEq(uint8(eq.session(_ts(2026, 11, 30, 2, 0))), uint8(OVERNIGHT)); // Sun 21:00 -> Mon overnight
    }

    function test_lastCloseAndNextOpen() public view {
        // Saturday noon -> Friday's 13:00 early close (18:00 UTC); next open Monday 09:30 (14:30 UTC)
        uint256 sat = _ts(2026, 11, 28, 17, 0);
        assertEq(eq.lastClose(sat), _ts(2026, 11, 27, 18, 0));
        assertEq(eq.nextOpen(sat), _ts(2026, 11, 30, 14, 30));
        // Thanksgiving -> Wednesday 16:00 close; Friday 09:30 open
        uint256 thx = _ts(2026, 11, 26, 16, 0);
        assertEq(eq.lastClose(thx), _ts(2026, 11, 25, 21, 0));
        assertEq(eq.nextOpen(thx), _ts(2026, 11, 27, 14, 30));
    }

    // ---------------------------------------------------------------- gap risk

    function test_gapConfGrowsWithSqrtTime() public view {
        // 16h after Tuesday's close: 8 * sqrt(16) = 32 bps
        assertEq(eq.gapConfBps(_ts(2026, 11, 25, 13, 0)), 32);
        // 1h after close: 8 bps
        assertEq(eq.gapConfBps(_ts(2026, 11, 24, 22, 0)), 8);
        // regular session: 0
        assertEq(eq.gapConfBps(_ts(2026, 11, 24, 15, 0)), 0);
        // capped at max over a long gap
        assertLe(eq.gapConfBps(_ts(2026, 12, 6, 0, 0)), 150);
    }

    function test_getPriceWidensConfidenceWhenClosed() public {
        vm.warp(_ts(2026, 11, 26, 16, 0)); // Thanksgiving, 19h after Wednesday close
        _refresh();
        IOracleAdapter.PriceData memory d = eq.getPrice(address(stock));
        assertFalse(d.marketOpen);
        uint256 gap = eq.gapConfBps(block.timestamp); // 8 * sqrt(19) = 34
        assertEq(gap, 34);
        assertApproxEqAbs(d.conf, PRICE / 10_000 + (PRICE * gap) / 10_000, 1e10);
    }

    function test_regularSessionIsOpenAndTight() public view {
        IOracleAdapter.PriceData memory d = eq.getPrice(address(stock));
        assertTrue(d.marketOpen);
        assertEq(d.conf, PRICE / 10_000);
    }

    function test_nonEquityPassesThrough() public view {
        IOracleAdapter.PriceData memory d = eq.getPrice(address(usdc));
        assertEq(d.price, 1e18);
        assertEq(d.conf, 0);
        assertTrue(d.marketOpen);
    }

    // ---------------------------------------------------------------- pool integration

    function test_holidaySwapPaysClosedAndGapPremium() public {
        MeridianPool.Quote memory open = pool.quote(address(usdc), address(stock), 500e6);
        vm.warp(_ts(2026, 11, 26, 16, 0));
        _refresh();
        MeridianPool.Quote memory closed = pool.quote(address(usdc), address(stock), 500e6);
        assertFalse(closed.marketOpenOut);
        assertEq(closed.spread.closed, 15);
        assertEq(closed.spread.confidence, open.spread.confidence + 34);
        assertGt(closed.spread.total, open.spread.total);

        vm.prank(trader);
        uint256 out = pool.swap(address(usdc), address(stock), 500e6, closed.amountOut, trader);
        assertEq(out, closed.amountOut);
    }

    function test_closedMarketCapsTradeSize() public {
        vm.warp(_ts(2026, 11, 26, 16, 0));
        _refresh();
        vm.prank(trader);
        vm.expectRevert(abi.encodeWithSelector(MeridianPool.TradeTooLarge.selector, 2_000e18, 1_000e18));
        pool.swap(address(usdc), address(stock), 2_000e6, 0, trader);
    }

    function test_frozenEquityRejectsEverySwap() public {
        vm.prank(keeper);
        eq.setFrozen(address(stock), true, "stock split");
        vm.prank(trader);
        vm.expectRevert(
            abi.encodeWithSelector(MeridianPool.ConfidenceTooWide.selector, address(stock), 10_000, 300)
        );
        pool.swap(address(usdc), address(stock), 100e6, 0, trader);

        vm.prank(keeper);
        eq.setFrozen(address(stock), false, "split applied");
        vm.prank(trader);
        pool.swap(address(usdc), address(stock), 100e6, 0, trader);
    }

    function test_earningsWindowAddsConfidence() public {
        vm.prank(keeper);
        eq.setEventWindow(address(stock), uint64(block.timestamp), uint64(block.timestamp + 1 days), 120, "Q4 earnings");
        MeridianPool.Quote memory q = pool.quote(address(usdc), address(stock), 500e6);
        assertEq(q.spread.confidence, 1 + 120);
        vm.warp(block.timestamp + 1 days);
        _refresh();
        // window over; also now Wednesday 10:00 regular session
        q = pool.quote(address(usdc), address(stock), 500e6);
        assertEq(q.spread.confidence, 1);
    }

    // ---------------------------------------------------------------- access + bounds

    function test_onlyKeeperCanFreezeOrSetEvents() public {
        vm.expectRevert();
        eq.setFrozen(address(stock), true, "x");
        vm.expectRevert();
        eq.setEventWindow(address(stock), 0, 1, 1, "x");
    }

    function test_onlyAdminCanSetCalendar() public {
        uint256[] memory d = new uint256[](1);
        EquitySessionOracle.DayStatus[] memory s = new EquitySessionOracle.DayStatus[](1);
        vm.prank(keeper);
        vm.expectRevert();
        eq.setDayStatus(d, s);
    }

    function test_boundsEnforced() public {
        vm.startPrank(keeper);
        vm.expectRevert(abi.encodeWithSelector(EquitySessionOracle.OutOfBounds.selector, "confBps"));
        eq.setEventWindow(address(stock), 0, 1, 501, "x");
        vm.expectRevert(abi.encodeWithSelector(EquitySessionOracle.OutOfBounds.selector, "window"));
        eq.setEventWindow(address(stock), 0, 4 days, 100, "x");
        vm.expectRevert(abi.encodeWithSelector(EquitySessionOracle.NotListed.selector, address(usdc)));
        eq.setFrozen(address(usdc), true, "x");
        vm.stopPrank();
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(EquitySessionOracle.OutOfBounds.selector, "perSqrtHourBps"));
        eq.setGapParams(51, 100);
    }
}
