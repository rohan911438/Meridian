// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Fixture} from "../utils/Fixture.sol";
import {MeridianPool} from "../../src/MeridianPool.sol";
import {TestStable} from "../../src/tokens/TestStable.sol";

/// @notice Random sequences of swaps, deposits and withdrawals at constant oracle prices.
contract PoolHandler is Test {
    MeridianPool public pool;
    TestStable[4] public tokens;
    address[3] public actors;
    uint256 public swaps;
    uint256 public maxSeenSpread;

    constructor(MeridianPool pool_, TestStable[4] memory tokens_) {
        pool = pool_;
        tokens = tokens_;
        actors = [makeAddr("a1"), makeAddr("a2"), makeAddr("a3")];
        for (uint256 i; i < 3; ++i) {
            for (uint256 j; j < 4; ++j) {
                vm.prank(actors[i]);
                tokens[j].approve(address(pool), type(uint256).max);
            }
        }
    }

    function swap(uint256 actorSeed, uint256 inSeed, uint256 outSeed, uint256 amount) external {
        address actor = actors[actorSeed % 3];
        TestStable tin = tokens[inSeed % 4];
        TestStable tout = tokens[outSeed % 4];
        if (address(tin) == address(tout)) return;
        amount = bound(amount, 1e6, 5_000e6);
        try pool.quote(address(tin), address(tout), amount) returns (MeridianPool.Quote memory q) {
            if (q.spread.total > maxSeenSpread) maxSeenSpread = q.spread.total;
        } catch {
            return;
        }
        vm.prank(actor);
        try pool.swap(address(tin), address(tout), amount, 0, actor) {
            swaps++;
        } catch {}
    }

    function deposit(uint256 actorSeed, uint256 amount) external {
        address actor = actors[actorSeed % 3];
        amount = bound(amount, 1e6, 50_000e6);
        vm.prank(actor);
        pool.deposit(amount, actor);
    }

    function withdraw(uint256 actorSeed, uint256 amount) external {
        address actor = actors[actorSeed % 3];
        uint256 max = pool.maxWithdraw(actor);
        if (max == 0) return;
        amount = bound(amount, 1, max);
        vm.prank(actor);
        pool.withdraw(amount, actor, actor);
    }
}

contract PoolInvariantTest is Fixture {
    PoolHandler handler;
    uint256 initialSharePrice;

    function setUp() public override {
        super.setUp();
        handler = new PoolHandler(pool, [usdc, eur, mxn, brl]);
        TestStable[4] memory ts = [usdc, eur, mxn, brl];
        for (uint256 i; i < 3; ++i) {
            for (uint256 j; j < 4; ++j) {
                ts[j].mint(handler.actors(i), 1e15);
            }
        }
        initialSharePrice = pool.convertToAssets(1e12);
        targetContract(address(handler));
    }

    /// LP share value never falls at constant prices: every swap pays a non-negative spread.
    function invariant_sharePriceNeverDecreases() public view {
        assertGe(pool.convertToAssets(1e12), initialSharePrice);
    }

    /// Spreads never exceed the global clamp.
    function invariant_spreadWithinMax() public view {
        assertLe(handler.maxSeenSpread(), risk.globalConfig().maxSpreadBps);
    }

    /// NAV is fully backed by real token balances.
    function invariant_navBackedByBalances() public view {
        uint256 sum;
        address[] memory list = risk.assets();
        for (uint256 i; i < list.length; ++i) {
            sum += pool.valueUsd(list[i]);
        }
        assertEq(pool.navUsd(), sum);
    }
}
