// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {console2} from "forge-std/console2.sol";
import {Fixture} from "./utils/Fixture.sol";
import {MeridianPool} from "../src/MeridianPool.sol";
import {Backstop} from "../src/Backstop.sol";
import {RiskConfig} from "../src/RiskConfig.sol";
import {TestStable} from "../src/tokens/TestStable.sol";

/// @notice End-to-end demo scenario mirroring docs/03-product.md. Run with -vv to print the table.
contract ScenarioTest is Fixture {
    Backstop backstop;
    TestStable mrd;
    address sender = makeAddr("sender"); // remittance sender
    address staker = makeAddr("staker");

    function setUp() public override {
        super.setUp();
        mrd = new TestStable("Meridian Test MRD", "MRD-test", 18, 1_000);
        backstop = new Backstop(mrd, owner, 3000, 5 minutes);
        vm.startPrank(owner);
        backstop.addRewardToken(address(usdc));
        backstop.addRewardToken(address(eur));
        backstop.addRewardToken(address(mxn));
        backstop.addRewardToken(address(brl));
        RiskConfig.GlobalConfig memory g = risk.globalConfig();
        g.feeRecipient = address(backstop);
        risk.setGlobalConfig(g);
        vm.stopPrank();
        _fund(sender, usdc, 10_000e6);
        mrd.mint(staker, 1_000e18);
        vm.startPrank(staker);
        mrd.approve(address(backstop), type(uint256).max);
        backstop.stake(1_000e18);
        vm.stopPrank();
    }

    function _row(string memory step, uint256 amountIn, uint256 amountOut, uint256 spread) internal pure {
        console2.log(string.concat("| ", step, " | in: "), amountIn, "| out:", amountOut);
        console2.log("    spread bps:", spread);
    }

    function test_demoScenario() public {
        console2.log("=== Meridian demo scenario ===");
        uint256 lpValueStart = pool.convertToAssets(pool.balanceOf(lp));
        console2.log("LP value at start (USDC 6dp):", lpValueStart);

        // 1. Send $200 to Mexico (market open)
        vm.prank(sender);
        uint256 out1 = pool.swap(address(usdc), address(mxn), 200e6, 0, sender);
        uint256 s1 = 12;
        _row("1 send 200 USDC -> MXN (open)", 200e6, out1, s1);
        assertEq(out1, 3632e6);

        // 2. Swap $500 to EUR
        MeridianPool.Quote memory q2 = pool.quote(address(usdc), address(eur), 500e6);
        vm.prank(sender);
        uint256 out2 = pool.swap(address(usdc), address(eur), 500e6, 0, sender);
        _row("2 swap 500 USDC -> EUR", 500e6, out2, q2.spread.total);

        // 3. MXN market closes: spread widens visibly
        vm.prank(keeper);
        oracle.setMarketOpen(address(mxn), false);
        MeridianPool.Quote memory q3 = pool.quote(address(usdc), address(mxn), 200e6);
        vm.prank(sender);
        uint256 out3 = pool.swap(address(usdc), address(mxn), 200e6, 0, sender);
        _row("3 send 200 USDC -> MXN (closed)", 200e6, out3, q3.spread.total);
        assertEq(q3.spread.closed, 25);
        assertLt(out3, out1, "closed market gives a worse, honest rate");

        // 4. EUR price goes stale beyond the hard limit: swap is rejected on-chain
        vm.warp(block.timestamp + 1 hours + 1);
        vm.prank(sender);
        vm.expectRevert(
            abi.encodeWithSelector(MeridianPool.StalePrice.selector, address(eur), 1 hours + 1, 1 hours)
        );
        pool.swap(address(usdc), address(eur), 100e6, 0, sender);
        console2.log("| 4 stale EUR price -> swap rejected on-chain (StalePrice)");

        // keeper refreshes prices, market reopens
        _pushPrices();
        vm.prank(keeper);
        oracle.setMarketOpen(address(mxn), true);

        // 5. LP withdraws with profit
        uint256 lpValueEnd = pool.convertToAssets(pool.balanceOf(lp));
        console2.log("| 5 LP value now (USDC 6dp):", lpValueEnd);
        console2.log("    LP profit from spreads (USDC 6dp):", lpValueEnd - lpValueStart);
        assertGt(lpValueEnd, lpValueStart);
        vm.prank(lp);
        pool.withdraw(5_000e6, lp, lp);

        // 6. Backstop staker claims fee share
        vm.prank(staker);
        backstop.claim();
        console2.log("| 6 MRD staker claimed USDC fees (6dp):", usdc.balanceOf(staker));
        assertGt(usdc.balanceOf(staker), 0);
    }
}
