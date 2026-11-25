// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IOracleAdapter
/// @notice Single price interface the Meridian pool trusts. Implementations may wrap a manual keeper feed
///         (testnet), Pyth, Chainlink, or a combination.
/// @dev Prices and confidence are expressed as 1e18 USD per 1 whole token. Policy (staleness limits,
///      confidence limits) lives in RiskConfig / MeridianPool, not in adapters.
interface IOracleAdapter {
    struct PriceData {
        /// @notice Mid price, 1e18 USD per 1 whole token.
        uint256 price;
        /// @notice Confidence interval (absolute, same units as price).
        uint256 conf;
        /// @notice Timestamp of the last price update.
        uint64 updatedAt;
        /// @notice Whether the underlying reference market is currently open.
        bool marketOpen;
    }

    /// @notice Returns the latest price data for `token`. Reverts if the token is not supported.
    function getPrice(address token) external view returns (PriceData memory);

    /// @notice Whether `token` has a configured feed.
    function isSupported(address token) external view returns (bool);
}
