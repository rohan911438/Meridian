// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {TestStable} from "../../src/tokens/TestStable.sol";
import {ManualOracleAdapter} from "../../src/oracle/ManualOracleAdapter.sol";
import {RiskConfig} from "../../src/RiskConfig.sol";
import {MeridianPool} from "../../src/MeridianPool.sol";
import {RiskDefaults} from "../../script/RiskDefaults.sol";

/// @notice Shared deployment used by pool, vault and scenario tests.
///         Seeds a $100k pool at target weights: 40% USDC, 25% EUR, 20% MXN, 15% BRL.
abstract contract Fixture is Test {
    TestStable usdc;
    TestStable eur;
    TestStable mxn;
    TestStable brl;
    ManualOracleAdapter oracle;
    RiskConfig risk;
    MeridianPool pool;

    address owner = makeAddr("owner");
    address keeper = makeAddr("keeper");
    address guardian = makeAddr("guardian");
    address feeRecipient = makeAddr("feeRecipient");
    address lp = makeAddr("lp");
    address trader = makeAddr("trader");

    uint256 constant EUR_PRICE = 1.08e18;
    uint256 constant MXN_PRICE = 0.055e18;
    uint256 constant BRL_PRICE = 0.18e18;

    function setUp() public virtual {
        vm.warp(1_750_000_000);
        usdc = new TestStable("Meridian Test USDC", "mUSDC", 6, 10_000);
        eur = new TestStable("Meridian Test EURC", "mEURC", 6, 10_000);
        mxn = new TestStable("Meridian Test MXN", "mMXN", 6, 200_000);
        brl = new TestStable("Meridian Test BRL", "mBRL", 6, 50_000);

        oracle = new ManualOracleAdapter(owner, keeper);
        risk = new RiskConfig(owner, feeRecipient, guardian);
        pool = new MeridianPool(usdc, oracle, risk);

        vm.startPrank(owner);
        oracle.setPeg(address(usdc), 1e18);
        risk.setAssetConfig(address(usdc), RiskDefaults.usdc());
        risk.setAssetConfig(address(eur), RiskDefaults.eur());
        risk.setAssetConfig(address(mxn), RiskDefaults.mxn());
        risk.setAssetConfig(address(brl), RiskDefaults.brl());
        vm.stopPrank();

        _pushPrices();
        _seedPool();
    }

    function _pushPrices() internal {
        vm.startPrank(keeper);
        oracle.setPrice(address(eur), EUR_PRICE, 0.0001e18); // ~0.93 bp -> 1 bp
        oracle.setPrice(address(mxn), MXN_PRICE, 0.000005e18); // ~0.91 bp -> 1 bp
        oracle.setPrice(address(brl), BRL_PRICE, 0.000018e18); // 1 bp
        vm.stopPrank();
    }

    function _seedPool() internal {
        usdc.mint(lp, 40_000e6);
        vm.startPrank(lp);
        usdc.approve(address(pool), type(uint256).max);
        pool.deposit(40_000e6, lp);
        vm.stopPrank();
        // Inventory seeding (on testnet: the deployer donates; on mainnet: issuer mint/redeem rebalancing)
        eur.mint(address(pool), 23_148_148148); // ~$25,000
        mxn.mint(address(pool), 363_636_363636); // ~$20,000
        brl.mint(address(pool), 83_333_333333); // ~$15,000
    }

    function _fund(address who, TestStable t, uint256 amount) internal {
        t.mint(who, amount);
        vm.prank(who);
        t.approve(address(pool), type(uint256).max);
    }
}
