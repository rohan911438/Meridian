// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Fixture} from "./utils/Fixture.sol";
import {MeridianPool} from "../src/MeridianPool.sol";
import {RiskConfig} from "../src/RiskConfig.sol";
import {RiskDefaults} from "../script/RiskDefaults.sol";

contract MeridianPoolSwapTest is Fixture {
    function setUp() public override {
        super.setUp();
        _fund(trader, usdc, 100_000e6);
    }

    /// Hand calculation (see docs/04-architecture.md):
    ///   usdIn = 200; base = 0 (USDC) + 10 (MXN) = 10; conf = 0 + 1 = 1;
    ///   skew: MXN $20,000 -> $19,800 vs target $20,000 => ceil(50 * 200 / 20000) = 1
    ///   total = 12 bps; fee = $0.24; out = 199.76 / 0.055 = 3632 MXN; protocol fee = 200 * 12bp * 15% = 0.036
    function test_quote_handCalculated_usdcToMxn() public view {
        MeridianPool.Quote memory q = pool.quote(address(usdc), address(mxn), 200e6);
        assertEq(q.spread.base, 10);
        assertEq(q.spread.closed, 0);
        assertEq(q.spread.confidence, 1);
        assertEq(q.spread.stale, 0);
        assertEq(q.spread.skew, 1);
        assertEq(q.spread.total, 12);
        assertEq(q.usdIn, 200e18);
        assertEq(q.feeUsd, 0.24e18);
        assertEq(q.amountOut, 3632e6);
        assertEq(q.protocolFee, 0.036e6);
    }

    function test_swap_matchesQuoteAndMovesBalances() public {
        MeridianPool.Quote memory q = pool.quote(address(usdc), address(mxn), 200e6);
        uint256 poolUsdcBefore = usdc.balanceOf(address(pool));

        vm.prank(trader);
        vm.expectEmit(true, true, true, true);
        emit MeridianPool.Swap(
            trader, trader, address(usdc), address(mxn), 200e6, 3632e6, 1e18, MXN_PRICE, 12, 0.036e6
        );
        uint256 out = pool.swap(address(usdc), address(mxn), 200e6, 3632e6, trader);

        assertEq(out, q.amountOut);
        assertEq(mxn.balanceOf(trader), 3632e6);
        assertEq(usdc.balanceOf(feeRecipient), 0.036e6);
        assertEq(usdc.balanceOf(address(pool)), poolUsdcBefore + 200e6 - 0.036e6);
    }

    function test_swap_increasesNavAtConstantPrices() public {
        uint256 navBefore = pool.navUsd();
        vm.prank(trader);
        pool.swap(address(usdc), address(eur), 1_000e6, 0, trader);
        assertGt(pool.navUsd(), navBefore);
    }

    function test_closedMarket_addsPremium() public {
        uint256 open = pool.quote(address(usdc), address(mxn), 200e6).spread.total;
        vm.prank(keeper);
        oracle.setMarketOpen(address(mxn), false);
        MeridianPool.Quote memory q = pool.quote(address(usdc), address(mxn), 200e6);
        assertEq(q.spread.closed, 25);
        assertEq(q.spread.total, open + 25);
        assertFalse(q.marketOpenOut);
    }

    function test_stalePremium_accruesAfterKnee() public {
        vm.warp(block.timestamp + 40 minutes); // 30 min past the 10 min knee => 5 bps per side (10/h)
        MeridianPool.Quote memory q = pool.quote(address(eur), address(mxn), 100e6);
        assertEq(q.spread.stale, 10);
    }

    function test_stalePrice_reverts() public {
        vm.warp(block.timestamp + 1 hours + 1);
        vm.expectRevert(
            abi.encodeWithSelector(MeridianPool.StalePrice.selector, address(mxn), 1 hours + 1, 1 hours)
        );
        pool.quote(address(usdc), address(mxn), 200e6);
        vm.prank(trader);
        vm.expectRevert();
        pool.swap(address(usdc), address(mxn), 200e6, 0, trader);
    }

    function test_closedMarket_allowsOlderPrices() public {
        vm.prank(keeper);
        oracle.setMarketOpen(address(mxn), false);
        vm.warp(block.timestamp + 48 hours);
        MeridianPool.Quote memory q = pool.quote(address(usdc), address(mxn), 200e6);
        assertEq(q.spread.stale, 0, "no stale premium while closed");
        assertEq(q.spread.closed, 25);
    }

    function test_lowConfidence_reverts() public {
        vm.prank(keeper);
        oracle.setPrice(address(mxn), MXN_PRICE, 0.0011e18); // 200 bps > 100 bps limit
        vm.expectRevert(abi.encodeWithSelector(MeridianPool.ConfidenceTooWide.selector, address(mxn), 200, 100));
        pool.quote(address(usdc), address(mxn), 200e6);
    }

    function test_spreadClampedToMax() public {
        vm.prank(keeper);
        oracle.setPrice(address(mxn), MXN_PRICE, 0.00055e18); // 100 bps conf
        RiskConfig.AssetConfig memory c = RiskDefaults.mxn();
        c.confMultiplier = 1000; // 10x => 1000 bps
        vm.prank(owner);
        risk.setAssetConfig(address(mxn), c);
        assertEq(pool.quote(address(usdc), address(mxn), 200e6).spread.total, 300);
    }

    function test_skew_growsAsInventoryDrains() public {
        uint256 small = pool.quote(address(usdc), address(mxn), 100e6).spread.skew;
        uint256 big = pool.quote(address(usdc), address(mxn), 10_000e6).spread.skew;
        assertGt(big, small);
        assertEq(big, 25); // MXN $20k -> $10k vs target $20k => 50 * 0.5
    }

    function test_noSkewWhenBuyingUsdc() public {
        _fund(trader, mxn, 1_000_000e6);
        assertEq(pool.quote(address(mxn), address(usdc), 100_000e6).spread.skew, 0);
    }

    function test_slippageGuard() public {
        vm.prank(trader);
        vm.expectRevert(abi.encodeWithSelector(MeridianPool.SlippageExceeded.selector, 3632e6, 3633e6));
        pool.swap(address(usdc), address(mxn), 200e6, 3633e6, trader);
    }

    function test_tradeSizeCaps_openAndClosed() public {
        vm.prank(trader);
        vm.expectRevert(abi.encodeWithSelector(MeridianPool.TradeTooLarge.selector, 25_001e18, 25_000e18));
        pool.swap(address(usdc), address(eur), 25_001e6, 0, trader);

        vm.prank(keeper);
        oracle.setMarketOpen(address(eur), false);
        vm.prank(trader);
        vm.expectRevert(abi.encodeWithSelector(MeridianPool.TradeTooLarge.selector, 2_501e18, 2_500e18));
        pool.swap(address(usdc), address(eur), 2_501e6, 0, trader);
    }

    function test_exposureCap() public {
        RiskConfig.AssetConfig memory c = RiskDefaults.mxn();
        c.maxExposureUsd = 21_000e18;
        vm.prank(owner);
        risk.setAssetConfig(address(mxn), c);
        _fund(trader, mxn, 1_000_000e6);
        vm.prank(trader);
        vm.expectRevert(); // $20k held + $2k in > $21k
        pool.swap(address(mxn), address(usdc), 40_000e6, 0, trader);
    }

    function test_insufficientLiquidity() public {
        RiskConfig.GlobalConfig memory g = risk.globalConfig();
        RiskConfig.AssetConfig memory c = RiskDefaults.brl();
        c.maxTradeUsdOpen = 1_000_000e18;
        c.maxTradeUsdClosed = 1_000_000e18;
        vm.startPrank(owner);
        risk.setAssetConfig(address(brl), c);
        c = RiskDefaults.usdc();
        c.maxTradeUsdOpen = 1_000_000e18;
        c.maxTradeUsdClosed = 1_000_000e18;
        risk.setAssetConfig(address(usdc), c);
        risk.setGlobalConfig(g);
        vm.stopPrank();
        vm.prank(trader);
        vm.expectRevert();
        pool.swap(address(usdc), address(brl), 20_000e6, 0, trader);
    }

    function test_pausedReverts() public {
        vm.prank(guardian);
        risk.pause();
        vm.prank(trader);
        vm.expectRevert(MeridianPool.Paused.selector);
        pool.swap(address(usdc), address(mxn), 200e6, 0, trader);
    }

    function test_disabledAssetReverts() public {
        RiskConfig.AssetConfig memory c = RiskDefaults.brl();
        c.enabled = false;
        vm.prank(owner);
        risk.setAssetConfig(address(brl), c);
        vm.expectRevert(abi.encodeWithSelector(MeridianPool.AssetDisabled.selector, address(brl)));
        pool.quote(address(usdc), address(brl), 1e6);
    }

    function test_inputValidation() public {
        vm.expectRevert(MeridianPool.SameToken.selector);
        pool.quote(address(usdc), address(usdc), 1e6);
        vm.expectRevert(MeridianPool.ZeroAmount.selector);
        pool.quote(address(usdc), address(mxn), 0);
        vm.prank(trader);
        vm.expectRevert(MeridianPool.ZeroRecipient.selector);
        pool.swap(address(usdc), address(mxn), 1e6, 0, address(0));
    }

    function testFuzz_quoteEqualsSwap(uint256 amountIn, bool toEur) public {
        amountIn = bound(amountIn, 1e6, 5_000e6);
        address out = toEur ? address(eur) : address(brl);
        uint256 quoted = pool.quote(address(usdc), out, amountIn).amountOut;
        vm.prank(trader);
        uint256 got = pool.swap(address(usdc), out, amountIn, 0, trader);
        assertEq(got, quoted);
    }

    function testFuzz_swapNeverLowersNav(uint256 amountIn) public {
        amountIn = bound(amountIn, 1e6, 20_000e6);
        uint256 navBefore = pool.navUsd();
        vm.prank(trader);
        pool.swap(address(usdc), address(mxn), amountIn, 0, trader);
        assertGe(pool.navUsd(), navBefore);
    }
}
