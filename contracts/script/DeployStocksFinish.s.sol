// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {stdJson} from "forge-std/StdJson.sol";
import {TestStable} from "../src/tokens/TestStable.sol";
import {ManualOracleAdapter} from "../src/oracle/ManualOracleAdapter.sol";
import {EquitySessionOracle} from "../src/oracle/EquitySessionOracle.sol";
import {IOracleAdapter} from "../src/interfaces/IOracleAdapter.sol";
import {RiskConfig} from "../src/RiskConfig.sol";
import {MeridianPool} from "../src/MeridianPool.sol";
import {Backstop} from "../src/Backstop.sol";
import {RiskDefaults} from "./RiskDefaults.sol";
import {DeployStocks} from "./DeployStocks.s.sol";

/// @notice Idempotent continuation of DeployStocks for when an RPC drops mid-broadcast. Reads the stock tokens and
///         EquitySessionOracle already on-chain from deployments/<chainId>-stocks.json and performs only the
///         steps that have not happened yet.
contract DeployStocksFinish is DeployStocks {
    using stdJson for string;

    function run() external override returns (Out memory o) {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);
        string memory fx = vm.readFile(string.concat("./deployments/", vm.toString(block.chainid), ".json"));
        string memory st = vm.readFile(string.concat("./deployments/", vm.toString(block.chainid), "-stocks.json"));
        TestStable usdc = TestStable(fx.readAddress(".mUSDC"));
        Backstop backstop = Backstop(fx.readAddress(".Backstop"));
        ManualOracleAdapter raw = ManualOracleAdapter(fx.readAddress(".ManualOracleAdapter"));

        o.eq = EquitySessionOracle(st.readAddress(".EquitySessionOracle"));
        uint256[6] memory prices;
        for (uint256 i; i < 6; ++i) {
            o.stocks[i] = TestStable(st.readAddress(string.concat(".m", TICKERS[i])));
            prices[i] = raw.getPrice(address(o.stocks[i])).price;
        }

        vm.startBroadcast(pk);
        for (uint256 i; i < 6; ++i) {
            (bool listed,,,,) = o.eq.equities(address(o.stocks[i]));
            if (!listed) o.eq.listEquity(address(o.stocks[i]), true);
        }
        _setCalendar(o.eq);

        o.risk = new RiskConfig(deployer, address(backstop), deployer);
        o.risk.setAssetConfig(address(usdc), RiskDefaults.stockDeskUsdc());
        for (uint256 i; i < 6; ++i) {
            o.risk.setAssetConfig(address(o.stocks[i]), RiskDefaults.stock(1000));
            backstop.addRewardToken(address(o.stocks[i]));
        }
        o.pool = new MeridianPool(usdc, IOracleAdapter(address(o.eq)), o.risk);

        usdc.mint(deployer, 40_000e6);
        usdc.approve(address(o.pool), type(uint256).max);
        o.pool.deposit(40_000e6, deployer);
        for (uint256 i; i < 6; ++i) {
            o.stocks[i].mint(address(o.pool), (10_000e18 * 1e8) / prices[i]);
        }
        vm.stopBroadcast();
        _write(o);
    }
}
