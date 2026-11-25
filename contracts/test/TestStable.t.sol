// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {TestStable} from "../src/tokens/TestStable.sol";

contract TestStableTest is Test {
    TestStable token;
    address alice = makeAddr("alice");

    function setUp() public {
        token = new TestStable("Meridian Test MXN", "mMXN", 6, 10_000);
    }

    function test_metadata() public view {
        assertEq(token.decimals(), 6);
        assertEq(token.symbol(), "mMXN");
        assertEq(token.faucetLimit(), 10_000e6);
    }

    function test_ownerMint() public {
        token.mint(alice, 5e6);
        assertEq(token.balanceOf(alice), 5e6);
    }

    function test_mint_revertsForNonOwner() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        token.mint(alice, 1);
    }

    function test_faucet_withinLimit() public {
        vm.prank(alice);
        vm.expectEmit(true, false, false, true);
        emit TestStable.FaucetClaimed(alice, 4_000e6);
        token.faucet(4_000e6);
        assertEq(token.balanceOf(alice), 4_000e6);
        assertEq(token.faucetRemaining(alice), 6_000e6);
    }

    function test_faucet_revertsOverLimit() public {
        vm.startPrank(alice);
        token.faucet(9_000e6);
        vm.expectRevert(abi.encodeWithSelector(TestStable.FaucetLimitExceeded.selector, 2_000e6, 1_000e6));
        token.faucet(2_000e6);
        vm.stopPrank();
    }

    function test_faucet_resetsAfterWindow() public {
        vm.startPrank(alice);
        token.faucet(10_000e6);
        vm.warp(block.timestamp + 1 days);
        assertEq(token.faucetRemaining(alice), 10_000e6);
        token.faucet(10_000e6);
        vm.stopPrank();
        assertEq(token.balanceOf(alice), 20_000e6);
    }

    function testFuzz_faucet_neverExceedsLimitPerWindow(uint256 a, uint256 b) public {
        a = bound(a, 0, 10_000e6);
        b = bound(b, 0, 20_000e6);
        vm.startPrank(alice);
        token.faucet(a);
        if (a + b > 10_000e6) {
            vm.expectRevert();
            token.faucet(b);
        } else {
            token.faucet(b);
        }
        vm.stopPrank();
        assertLe(token.balanceOf(alice), 10_000e6);
    }
}
