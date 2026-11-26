// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {RiskConfig} from "../src/RiskConfig.sol";

/// @title RiskDefaults
/// @notice Default risk parameters for the four testnet assets. Mirrors docs/04-architecture.md.
library RiskDefaults {
    function usdc() internal pure returns (RiskConfig.AssetConfig memory c) {
        c = _base();
        c.baseSpreadBps = 0;
        c.closedPremiumBps = 0;
        c.targetWeightBps = 4000;
        c.maxSkewPremiumBps = 0; // USDC is the numeraire, never charged skew
        c.maxExposureUsd = type(uint128).max;
    }

    function eur() internal pure returns (RiskConfig.AssetConfig memory c) {
        c = _base();
        c.baseSpreadBps = 4;
        c.closedPremiumBps = 20;
        c.targetWeightBps = 2500;
    }

    function mxn() internal pure returns (RiskConfig.AssetConfig memory c) {
        c = _base();
        c.baseSpreadBps = 10;
        c.closedPremiumBps = 25;
        c.targetWeightBps = 2000;
    }

    function brl() internal pure returns (RiskConfig.AssetConfig memory c) {
        c = _base();
        c.baseSpreadBps = 12;
        c.closedPremiumBps = 30;
        c.targetWeightBps = 1500;
    }

    /// @notice USDC as the cash leg of the Stock Desk (40% target, six stocks at 10% each).
    function stockDeskUsdc() internal pure returns (RiskConfig.AssetConfig memory c) {
        c = usdc();
        c.targetWeightBps = 4000;
    }

    /// @notice A tokenized US stock. Confidence is set by EquitySessionOracle (gap risk + events), so the limit
    ///         is wider than FX (3%) while a corporate-action freeze (100%) always rejects.
    function stock(uint16 targetWeightBps) internal pure returns (RiskConfig.AssetConfig memory c) {
        c = _base();
        c.baseSpreadBps = 8;
        c.closedPremiumBps = 15;
        c.maxConfBps = 300;
        c.targetWeightBps = targetWeightBps;
        c.maxSkewPremiumBps = 60;
        c.maxAgeOpen = 1 hours; // GitHub cron can lag; the keeper heartbeats every 8 min
        c.staleKneeAge = 10 minutes;
        c.stalePremiumBpsPerHour = 20;
        c.maxExposureUsd = 100_000e18;
        c.maxTradeUsdOpen = 10_000e18;
        c.maxTradeUsdClosed = 1_000e18;
    }

    function _base() private pure returns (RiskConfig.AssetConfig memory c) {
        c.enabled = true;
        c.stalePremiumBpsPerHour = 10;
        c.maxConfBps = 100; // conf/price > 1% => reject
        c.confMultiplier = 100; // 1 bp of conf => 1 bp of spread
        c.maxSkewPremiumBps = 50;
        c.maxAgeOpen = 1 hours;
        c.maxAgeClosed = 72 hours;
        c.staleKneeAge = 10 minutes;
        c.maxExposureUsd = 250_000e18;
        c.maxTradeUsdOpen = 25_000e18;
        c.maxTradeUsdClosed = 2_500e18;
    }
}
