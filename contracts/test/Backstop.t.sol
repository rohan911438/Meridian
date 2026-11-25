// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Fixture} from "./utils/Fixture.sol";
import {Backstop} from "../src/Backstop.sol";
import {RiskConfig} from "../src/RiskConfig.sol";
import {TestStable} from "../src/tokens/TestStable.sol";

contract BackstopTest is Fixture {
    Backstop backstop;
    TestStable mrd;
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address recap = makeAddr("recap");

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

        _stakeAs(alice, 700e18);
        _stakeAs(bob, 300e18);
        _fund(trader, usdc, 1_000_000e6);
    }

    function _stakeAs(address who, uint256 amount) internal {
        mrd.mint(who, amount);
        vm.startPrank(who);
        mrd.approve(address(backstop), type(uint256).max);
        backstop.stake(amount);
        vm.stopPrank();
    }

    function test_feesSplitProRata() public {
        for (uint256 i; i < 5; ++i) {
            vm.prank(trader);
            pool.swap(address(usdc), address(eur), 2_000e6, 0, trader);
        }
        uint256 fees = usdc.balanceOf(address(backstop));
        assertGt(fees, 0, "swap fees reached the backstop");

        vm.prank(alice);
        backstop.claim();
        vm.prank(bob);
        backstop.claim();
        assertApproxEqAbs(usdc.balanceOf(alice), (fees * 7) / 10, 2);
        assertApproxEqAbs(usdc.balanceOf(bob), (fees * 3) / 10, 2);
        assertLe(usdc.balanceOf(alice) + usdc.balanceOf(bob), fees, "never pays out more than received");
    }

    function test_pendingRewardsView() public {
        vm.prank(trader);
        pool.swap(address(usdc), address(eur), 10_000e6, 0, trader);
        uint256 fees = usdc.balanceOf(address(backstop));
        assertApproxEqAbs(backstop.pendingRewards(alice, address(usdc)), (fees * 7) / 10, 2);
    }

    function test_lateStakerDoesNotGetPastFees() public {
        vm.prank(trader);
        pool.swap(address(usdc), address(eur), 10_000e6, 0, trader);
        backstop.sync();
        address carol = makeAddr("carol");
        _stakeAs(carol, 1_000e18);
        vm.prank(carol);
        backstop.claim();
        assertEq(usdc.balanceOf(carol), 0);
    }

    function test_unstake_cooldownAndAmount() public {
        uint256 shares = backstop.sharesOf(bob);
        vm.prank(bob);
        backstop.requestUnstake(shares);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Backstop.CooldownActive.selector, block.timestamp + 5 minutes));
        backstop.unstake();
        vm.warp(block.timestamp + 5 minutes);
        vm.prank(bob);
        uint256 amount = backstop.unstake();
        assertEq(amount, 300e18);
        assertEq(mrd.balanceOf(bob), 300e18);
        assertEq(backstop.totalStaked(), 700e18);
    }

    function test_coverLoss_capAndProRata() public {
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(Backstop.SlashTooLarge.selector, 301e18, 300e18));
        backstop.coverLoss(301e18, recap, "incident-1");

        vm.prank(owner);
        vm.expectEmit(true, true, false, true);
        emit Backstop.LossCovered(300e18, recap, "incident-1");
        backstop.coverLoss(300e18, recap, "incident-1");

        assertEq(mrd.balanceOf(recap), 300e18);
        assertEq(backstop.stakedBalance(alice), 490e18); // 700 * 0.7
        assertEq(backstop.stakedBalance(bob), 210e18); // 300 * 0.7
    }

    function test_coolingDownStakeStillSlashable() public {
        uint256 shares = backstop.sharesOf(bob);
        vm.prank(bob);
        backstop.requestUnstake(shares);
        vm.prank(owner);
        backstop.coverLoss(100e18, recap, "incident-2");
        vm.warp(block.timestamp + 5 minutes);
        vm.prank(bob);
        assertEq(backstop.unstake(), 270e18); // 300 * 0.9
    }

    function test_coverLoss_onlyOwner() public {
        vm.prank(alice);
        vm.expectRevert();
        backstop.coverLoss(1e18, alice, "x");
    }

    function test_params_bounded() public {
        vm.startPrank(owner);
        vm.expectRevert(Backstop.OutOfBounds.selector);
        backstop.setParams(5001, 1 days);
        vm.expectRevert(Backstop.OutOfBounds.selector);
        backstop.setParams(3000, 31 days);
        backstop.setParams(2000, 7 days);
        vm.stopPrank();
        assertEq(backstop.maxSlashBps(), 2000);
        assertEq(backstop.cooldown(), 7 days);
    }

    function test_rewardToken_validation() public {
        vm.startPrank(owner);
        vm.expectRevert(Backstop.InvalidToken.selector);
        backstop.addRewardToken(address(mrd));
        vm.expectRevert(Backstop.InvalidToken.selector);
        backstop.addRewardToken(address(usdc));
        vm.stopPrank();
        assertEq(backstop.rewardTokens().length, 4);
    }

    function test_inputErrors() public {
        vm.startPrank(alice);
        vm.expectRevert(Backstop.ZeroAmount.selector);
        backstop.stake(0);
        vm.expectRevert(Backstop.InsufficientShares.selector);
        backstop.requestUnstake(type(uint128).max);
        vm.expectRevert(Backstop.NoRequest.selector);
        backstop.unstake();
        vm.stopPrank();
    }

    function testFuzz_rewardsNeverExceedFees(uint256 s1, uint256 s2, uint256 swapAmt) public {
        s1 = bound(s1, 1e18, 1_000_000e18);
        s2 = bound(s2, 1e18, 1_000_000e18);
        swapAmt = bound(swapAmt, 10e6, 20_000e6);
        address c = makeAddr("c");
        address d = makeAddr("d");
        _stakeAs(c, s1);
        vm.prank(trader);
        pool.swap(address(usdc), address(mxn), swapAmt, 0, trader);
        _stakeAs(d, s2);
        vm.prank(trader);
        pool.swap(address(usdc), address(eur), swapAmt, 0, trader);
        uint256 fees = usdc.balanceOf(address(backstop));
        address[4] memory who = [alice, bob, c, d];
        uint256 paid;
        for (uint256 i; i < 4; ++i) {
            vm.prank(who[i]);
            backstop.claim();
            paid += usdc.balanceOf(who[i]);
        }
        assertLe(paid, fees);
    }
}
