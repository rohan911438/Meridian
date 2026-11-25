// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {TestStable} from "../src/tokens/TestStable.sol";
import {ManualOracleAdapter} from "../src/oracle/ManualOracleAdapter.sol";
import {RiskConfig} from "../src/RiskConfig.sol";
import {MeridianPool} from "../src/MeridianPool.sol";
import {Backstop} from "../src/Backstop.sol";
import {RiskDefaults} from "./RiskDefaults.sol";

/// @notice Deploys and wires the full Meridian stack on Base Sepolia, seeds a $100k pool at target weights,
///         and writes addresses to deployments/<chainId>.json.
/// @dev Initial FX prices (1e18 USD per token) can be overridden with EUR_PRICE / MXN_PRICE / BRL_PRICE.
///      Defaults are ECB reference rates from 2026-11-25. The keeper keeps them fresh afterwards.
contract Deploy is Script {
    struct Deployed {
        TestStable usdc;
        TestStable eur;
        TestStable mxn;
        TestStable brl;
        TestStable mrd;
        ManualOracleAdapter oracle;
        RiskConfig risk;
        MeridianPool pool;
        Backstop backstop;
    }

    function run() external returns (Deployed memory d) {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);
        address keeper = vm.envOr("KEEPER_ADDRESS", deployer);
        uint256 eurPrice = vm.envOr("EUR_PRICE", uint256(1.0935e18));
        uint256 mxnPrice = vm.envOr("MXN_PRICE", uint256(0.05076e18));
        uint256 brlPrice = vm.envOr("BRL_PRICE", uint256(0.16945e18));

        vm.startBroadcast(pk);

        // 1. Test tokens (clearly labeled, not real issuers)
        d.usdc = new TestStable("Meridian Test USDC", "mUSDC", 6, 10_000);
        d.eur = new TestStable("Meridian Test EURC", "mEURC", 6, 10_000);
        d.mxn = new TestStable("Meridian Test MXN", "mMXN", 6, 200_000);
        d.brl = new TestStable("Meridian Test BRL", "mBRL", 6, 50_000);
        d.mrd = new TestStable("Meridian Test MRD", "MRD-test", 18, 1_000);

        // 2. Oracle: deployer is admin and also a keeper for the scripted demo; the keeper wallet runs prod updates
        d.oracle = new ManualOracleAdapter(deployer, keeper);
        d.oracle.grantRole(d.oracle.KEEPER_ROLE(), deployer);
        d.oracle.setPeg(address(d.usdc), 1e18);
        d.oracle.setPrice(address(d.eur), eurPrice, eurPrice / 10_000); // 1 bp confidence
        d.oracle.setPrice(address(d.mxn), mxnPrice, mxnPrice / 10_000);
        d.oracle.setPrice(address(d.brl), brlPrice, brlPrice / 10_000);

        // 3. Risk config with defaults from docs/04-architecture.md
        d.risk = new RiskConfig(deployer, deployer, deployer);
        d.risk.setAssetConfig(address(d.usdc), RiskDefaults.usdc());
        d.risk.setAssetConfig(address(d.eur), RiskDefaults.eur());
        d.risk.setAssetConfig(address(d.mxn), RiskDefaults.mxn());
        d.risk.setAssetConfig(address(d.brl), RiskDefaults.brl());

        // 4. Pool + backstop (5 min cooldown on testnet, 30% max slash)
        d.pool = new MeridianPool(d.usdc, d.oracle, d.risk);
        d.backstop = new Backstop(d.mrd, deployer, 3000, 5 minutes);
        d.backstop.addRewardToken(address(d.usdc));
        d.backstop.addRewardToken(address(d.eur));
        d.backstop.addRewardToken(address(d.mxn));
        d.backstop.addRewardToken(address(d.brl));
        RiskConfig.GlobalConfig memory g = d.risk.globalConfig();
        g.feeRecipient = address(d.backstop);
        d.risk.setGlobalConfig(g);

        // 5. Seed a $100k pool at target weights (40/25/20/15)
        d.usdc.mint(deployer, 40_000e6);
        d.usdc.approve(address(d.pool), type(uint256).max);
        d.pool.deposit(40_000e6, deployer);
        d.eur.mint(address(d.pool), (25_000e18 * 1e6) / eurPrice);
        d.mxn.mint(address(d.pool), (20_000e18 * 1e6) / mxnPrice);
        d.brl.mint(address(d.pool), (15_000e18 * 1e6) / brlPrice);

        vm.stopBroadcast();

        _write(d, deployer, keeper);
    }

    function _write(Deployed memory d, address deployer, address keeper) internal {
        string memory k = "deployment";
        vm.serializeUint(k, "chainId", block.chainid);
        vm.serializeUint(k, "deployedAt", block.timestamp);
        vm.serializeUint(k, "deployBlock", block.number);
        vm.serializeAddress(k, "deployer", deployer);
        vm.serializeAddress(k, "keeper", keeper);
        vm.serializeAddress(k, "mUSDC", address(d.usdc));
        vm.serializeAddress(k, "mEURC", address(d.eur));
        vm.serializeAddress(k, "mMXN", address(d.mxn));
        vm.serializeAddress(k, "mBRL", address(d.brl));
        vm.serializeAddress(k, "MRD", address(d.mrd));
        vm.serializeAddress(k, "ManualOracleAdapter", address(d.oracle));
        vm.serializeAddress(k, "RiskConfig", address(d.risk));
        vm.serializeAddress(k, "Backstop", address(d.backstop));
        string memory json = vm.serializeAddress(k, "MeridianPool", address(d.pool));
        string memory path = string.concat("./deployments/", vm.toString(block.chainid), ".json");
        vm.writeJson(json, path);
        console2.log("Deployment written to", path);
        console2.log("MeridianPool:", address(d.pool));
    }
}
