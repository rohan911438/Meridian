// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {stdJson} from "forge-std/StdJson.sol";
import {TestStable} from "../src/tokens/TestStable.sol";
import {ManualOracleAdapter} from "../src/oracle/ManualOracleAdapter.sol";
import {EquitySessionOracle} from "../src/oracle/EquitySessionOracle.sol";
import {UsEquityCalendar as Cal} from "../src/oracle/UsEquityCalendar.sol";
import {IOracleAdapter} from "../src/interfaces/IOracleAdapter.sol";
import {RiskConfig} from "../src/RiskConfig.sol";
import {MeridianPool} from "../src/MeridianPool.sol";
import {Backstop} from "../src/Backstop.sol";
import {RiskDefaults} from "./RiskDefaults.sol";

/// @notice Deploys the Meridian Stock Desk next to the FX desk on Base Sepolia:
///         six testnet mirrors of Coinbase tokenized stocks, the EquitySessionOracle (NYSE calendar on-chain),
///         a dedicated RiskConfig and an unchanged MeridianPool as the Stock Desk vault. Fees flow to the existing
///         $MRD Backstop, so one backstop covers both desks. Seeds $100k: 40% USDC, 10% per stock.
/// @dev Reads the FX deployment from deployments/<chainId>.json. Initial prices are Coinbase tokenized-stock NAVs
///      (1e18 USD per token) from 2026-11-26 and can be overridden with <TICKER>_PRICE. The keeper refreshes them.
contract DeployStocks is Script {
    using stdJson for string;

    string[6] internal TICKERS = ["AAPL", "NVDA", "TSLA", "GOOGL", "MSFT", "AMZN"];
    uint256[6] internal DEFAULT_PRICES =
        [uint256(355.08e18), 151.53e18, 381.825e18, 274.35e18, 490.829e18, 247.16e18];

    struct Out {
        TestStable[6] stocks;
        EquitySessionOracle eq;
        RiskConfig risk;
        MeridianPool pool;
    }

    function run() external virtual returns (Out memory o) {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);
        string memory fx = vm.readFile(string.concat("./deployments/", vm.toString(block.chainid), ".json"));
        address keeper = fx.readAddress(".keeper");
        TestStable usdc = TestStable(fx.readAddress(".mUSDC"));
        ManualOracleAdapter raw = ManualOracleAdapter(fx.readAddress(".ManualOracleAdapter"));
        Backstop backstop = Backstop(fx.readAddress(".Backstop"));

        uint256[6] memory prices;
        for (uint256 i; i < 6; ++i) {
            prices[i] = vm.envOr(string.concat(TICKERS[i], "_PRICE"), DEFAULT_PRICES[i]);
        }

        vm.startBroadcast(pk);

        // 1. Testnet mirrors (8 decimals like Coinbase B20 stock tokens). No public faucet: you buy them with USDC.
        for (uint256 i; i < 6; ++i) {
            o.stocks[i] = new TestStable(
                string.concat("Meridian Testnet ", TICKERS[i], " (mirror, not a security)"),
                string.concat("m", TICKERS[i]),
                8,
                0
            );
            raw.setPrice(address(o.stocks[i]), prices[i], prices[i] / 10_000); // 1 bp feed confidence
        }

        // 2. Session oracle: 8 bps per sqrt(hour) of gap risk, capped at 150 bps
        o.eq = new EquitySessionOracle(IOracleAdapter(address(raw)), deployer, keeper, 8, 150);
        o.eq.grantRole(o.eq.KEEPER_ROLE(), deployer);
        for (uint256 i; i < 6; ++i) {
            o.eq.listEquity(address(o.stocks[i]), true);
        }
        _setCalendar(o.eq);

        // 3. Stock Desk risk + vault
        o.risk = new RiskConfig(deployer, address(backstop), deployer);
        o.risk.setAssetConfig(address(usdc), RiskDefaults.stockDeskUsdc());
        for (uint256 i; i < 6; ++i) {
            o.risk.setAssetConfig(address(o.stocks[i]), RiskDefaults.stock(1000));
            backstop.addRewardToken(address(o.stocks[i]));
        }
        o.pool = new MeridianPool(usdc, IOracleAdapter(address(o.eq)), o.risk);

        // 4. Seed $100k at target weights
        usdc.mint(deployer, 40_000e6);
        usdc.approve(address(o.pool), type(uint256).max);
        o.pool.deposit(40_000e6, deployer);
        for (uint256 i; i < 6; ++i) {
            o.stocks[i].mint(address(o.pool), (10_000e18 * 1e8) / prices[i]);
        }

        vm.stopBroadcast();
        _write(o);
    }

    /// @dev NYSE holidays and early closes, Dec 2026 - Dec 2027 (plus Thanksgiving week 2026).
    function _setCalendar(EquitySessionOracle eq) internal {
        uint256[14] memory h = [
            Cal.daysFromCivil(2026, 11, 26), // Thanksgiving
            Cal.daysFromCivil(2026, 12, 25), // Christmas
            Cal.daysFromCivil(2027, 1, 1),
            Cal.daysFromCivil(2027, 1, 18), // MLK
            Cal.daysFromCivil(2027, 2, 15), // Presidents
            Cal.daysFromCivil(2027, 3, 26), // Good Friday
            Cal.daysFromCivil(2027, 5, 31), // Memorial
            Cal.daysFromCivil(2027, 6, 18), // Juneteenth (observed)
            Cal.daysFromCivil(2027, 7, 5), // Independence (observed)
            Cal.daysFromCivil(2027, 9, 6), // Labor
            Cal.daysFromCivil(2027, 11, 25), // Thanksgiving
            Cal.daysFromCivil(2027, 12, 24), // Christmas (observed)
            Cal.daysFromCivil(2026, 11, 27), // early close
            Cal.daysFromCivil(2026, 12, 24) // early close
        ];
        uint256[] memory d = new uint256[](15);
        EquitySessionOracle.DayStatus[] memory s = new EquitySessionOracle.DayStatus[](15);
        for (uint256 i; i < 12; ++i) {
            d[i] = h[i];
            s[i] = EquitySessionOracle.DayStatus.Holiday;
        }
        d[12] = h[12];
        d[13] = h[13];
        d[14] = Cal.daysFromCivil(2027, 11, 26);
        for (uint256 i = 12; i < 15; ++i) {
            s[i] = EquitySessionOracle.DayStatus.EarlyClose;
        }
        eq.setDayStatus(d, s);
    }

    function _write(Out memory o) internal {
        string memory k = "stocks";
        vm.serializeUint(k, "deployBlock", block.number);
        vm.serializeUint(k, "deployedAt", block.timestamp);
        for (uint256 i; i < 6; ++i) {
            vm.serializeAddress(k, string.concat("m", TICKERS[i]), address(o.stocks[i]));
        }
        vm.serializeAddress(k, "EquitySessionOracle", address(o.eq));
        vm.serializeAddress(k, "StockRiskConfig", address(o.risk));
        string memory json = vm.serializeAddress(k, "StockPool", address(o.pool));
        string memory path = string.concat("./deployments/", vm.toString(block.chainid), "-stocks.json");
        vm.writeJson(json, path);
        console2.log("Stock desk written to", path);
        console2.log("StockPool:", address(o.pool));
    }
}
