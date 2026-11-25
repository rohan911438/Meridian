// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC4626} from "@openzeppelin/contracts/interfaces/IERC4626.sol";
import {ERC4626} from "@openzeppelin/contracts/token/ERC20/extensions/ERC4626.sol";
import {Fixture} from "./utils/Fixture.sol";
import {MeridianPool} from "../src/MeridianPool.sol";
import {RiskConfig} from "../src/RiskConfig.sol";

contract MeridianPoolVaultTest is Fixture {
    address lp2 = makeAddr("lp2");
    address attacker = makeAddr("attacker");

    function setUp() public override {
        super.setUp();
        _fund(trader, usdc, 1_000_000e6);
        _fund(trader, mxn, 10_000_000e6);
        _fund(lp2, usdc, 100_000e6);
    }

    function test_navMatchesManualCalculation() public view {
        // 40,000 USDC + 23,148.148148 EUR * 1.08 + 363,636.363636 MXN * 0.055 + 83,333.333333 BRL * 0.18
        uint256 expected = 40_000e18 + (23_148_148148 * EUR_PRICE) / 1e6 + (363_636_363636 * MXN_PRICE) / 1e6
            + (83_333_333333 * BRL_PRICE) / 1e6;
        assertEq(pool.navUsd(), expected);
        assertApproxEqAbs(pool.totalAssets(), 100_000e6, 1e6);
    }

    function test_feesAccrueToLps() public {
        uint256 shares = pool.balanceOf(lp);
        uint256 before = pool.convertToAssets(shares);
        for (uint256 i; i < 10; ++i) {
            vm.startPrank(trader);
            pool.swap(address(usdc), address(mxn), 1_000e6, 0, trader);
            pool.swap(address(mxn), address(usdc), 18_000e6, 0, trader);
            vm.stopPrank();
        }
        assertGt(pool.convertToAssets(shares), before, "LP value grows from spread");
    }

    function test_depositAfterGrowthGetsFairShares() public {
        vm.prank(trader);
        pool.swap(address(usdc), address(eur), 5_000e6, 0, trader);
        vm.prank(lp2);
        uint256 shares = pool.deposit(10_000e6, lp2);
        assertApproxEqRel(pool.convertToAssets(shares), 10_000e6, 1e12); // within 0.0001%
    }

    function test_instantLiquidity_respectsUsdcFloor() public {
        // NAV ~100k, USDC 40k, floor 20% => w <= (40k - 20k) / 0.8 = 25k
        assertApproxEqAbs(pool.instantLiquidity(), 25_000e6, 2e6);
        assertApproxEqAbs(pool.maxWithdraw(lp), 25_000e6, 2e6);
    }

    function test_withdraw_withinLiquidity() public {
        vm.prank(lp);
        pool.withdraw(10_000e6, lp, lp);
        assertEq(usdc.balanceOf(lp), 10_000e6);
    }

    function test_withdraw_beyondFloorReverts() public {
        uint256 max = pool.maxWithdraw(lp);
        vm.prank(lp);
        vm.expectRevert(abi.encodeWithSelector(ERC4626.ERC4626ExceededMaxWithdraw.selector, lp, 30_000e6, max));
        pool.withdraw(30_000e6, lp, lp);
    }

    function test_queue_requestClaim() public {
        uint256 shares = pool.balanceOf(lp) / 2; // ~$50k, beyond instant liquidity
        vm.prank(lp);
        uint256 id = pool.requestRedeem(shares);
        assertEq(pool.balanceOf(address(pool)), shares, "shares escrowed");

        vm.prank(lp);
        vm.expectRevert(abi.encodeWithSelector(MeridianPool.RequestNotReady.selector, block.timestamp + 1 hours));
        pool.claimRedeem(id, lp);

        // a trader buys MXN with USDC, refilling the pool's USDC
        vm.prank(trader);
        pool.swap(address(usdc), address(mxn), 15_000e6, 0, trader);

        vm.warp(block.timestamp + 1 hours);
        vm.prank(keeper);
        oracle.setPrice(address(mxn), MXN_PRICE, 0.000005e18);
        vm.startPrank(keeper);
        oracle.setPrice(address(eur), EUR_PRICE, 0.0001e18);
        oracle.setPrice(address(brl), BRL_PRICE, 0.000018e18);
        vm.stopPrank();

        uint256 expected = pool.previewRedeem(shares);
        vm.prank(lp);
        uint256 assets = pool.claimRedeem(id, lp);
        assertEq(assets, expected);
        assertEq(usdc.balanceOf(lp), assets);
        assertEq(pool.balanceOf(address(pool)), 0);

        vm.prank(lp);
        vm.expectRevert(MeridianPool.RequestAlreadySettled.selector);
        pool.claimRedeem(id, lp);
    }

    function test_queue_onlyOwnerAndCancel() public {
        vm.prank(lp);
        uint256 id = pool.requestRedeem(1_000e12);
        vm.prank(attacker);
        vm.expectRevert(MeridianPool.NotRequestOwner.selector);
        pool.claimRedeem(id, attacker);

        uint256 before = pool.balanceOf(lp);
        vm.prank(lp);
        pool.cancelRedeem(id);
        assertEq(pool.balanceOf(lp), before + 1_000e12);
        assertEq(pool.withdrawRequestCount(), 1);
    }

    function test_queue_insufficientUsdcReverts() public {
        uint256 shares = pool.balanceOf(lp); // whole pool ~$100k but only $40k USDC
        vm.prank(lp);
        uint256 id = pool.requestRedeem(shares);
        vm.warp(block.timestamp + 1 hours);
        _pushPrices();
        vm.prank(lp);
        vm.expectRevert();
        pool.claimRedeem(id, lp);
    }

    function test_staleNav_blocksDepositAndWithdraw() public {
        vm.warp(block.timestamp + 2 hours);
        vm.prank(lp2);
        vm.expectRevert(abi.encodeWithSelector(MeridianPool.NavUnavailable.selector, address(eur)));
        pool.deposit(1_000e6, lp2);
        vm.prank(lp);
        vm.expectRevert(abi.encodeWithSelector(MeridianPool.NavUnavailable.selector, address(eur)));
        pool.withdraw(1_000e6, lp, lp);
    }

    function test_paused_blocksDepositsButNotWithdrawals() public {
        vm.prank(guardian);
        risk.pause();
        assertEq(pool.maxDeposit(lp2), 0);
        vm.prank(lp2);
        vm.expectRevert();
        pool.deposit(1_000e6, lp2);
        vm.prank(lp);
        pool.withdraw(1_000e6, lp, lp);
        assertEq(usdc.balanceOf(lp), 1_000e6);
    }

    /// Classic first-depositor inflation attack on a fresh vault must not steal from the victim.
    function test_inflationAttack_fails() public {
        MeridianPool fresh = new MeridianPool(usdc, oracle, risk);
        usdc.mint(attacker, 10_001e6);
        usdc.mint(lp2, 10_000e6);

        vm.startPrank(attacker);
        usdc.approve(address(fresh), type(uint256).max);
        fresh.deposit(1, attacker);
        usdc.transfer(address(fresh), 10_000e6); // donation to inflate share price
        vm.stopPrank();

        vm.startPrank(lp2);
        usdc.approve(address(fresh), type(uint256).max);
        uint256 shares = fresh.deposit(10_000e6, lp2);
        vm.stopPrank();

        assertGt(shares, 0, "victim receives shares");
        uint256 victimValue = fresh.convertToAssets(shares);
        assertGt(victimValue, 9_990e6, "victim loses < 0.1%");

        uint256 attackerValue = fresh.convertToAssets(fresh.balanceOf(attacker));
        assertLt(attackerValue, 10_001e6, "attack is unprofitable");
    }

    function test_erc4626Metadata() public view {
        assertEq(pool.asset(), address(usdc));
        assertEq(pool.symbol(), "mvUSDC");
        assertEq(pool.decimals(), 12); // 6 + offset 6
        assertTrue(IERC4626(address(pool)).totalSupply() > 0);
    }
}
