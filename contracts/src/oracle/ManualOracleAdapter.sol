// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IOracleAdapter} from "../interfaces/IOracleAdapter.sol";

/// @title ManualOracleAdapter
/// @notice Keeper-pushed price feed for testnet. The off-chain keeper mirrors real FX rates (e.g. from Pyth
///         Hermes) and pushes them here. On mainnet this is replaced by Pyth / Chainlink adapters.
/// @dev A token can be "pegged" (e.g. USDC = $1): pegged tokens always report a fresh timestamp and an
///      open market, so they never block swaps or NAV.
contract ManualOracleAdapter is IOracleAdapter, AccessControl {
    bytes32 public constant KEEPER_ROLE = keccak256("KEEPER_ROLE");

    struct Feed {
        uint128 price;
        uint128 conf;
        uint64 updatedAt;
        bool marketOpen;
        bool supported;
        bool pegged;
    }

    mapping(address => Feed) internal _feeds;

    event PriceUpdated(address indexed token, uint256 price, uint256 conf, uint64 updatedAt);
    event MarketStatusChanged(address indexed token, bool open);
    event PegSet(address indexed token, uint256 price);

    error UnsupportedToken(address token);
    error InvalidPrice();
    error LengthMismatch();

    constructor(address admin, address keeper) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(KEEPER_ROLE, keeper);
    }

    // ---------------------------------------------------------------------
    // Keeper
    // ---------------------------------------------------------------------

    /// @notice Push a price for `token`. Marks the token as supported. New feeds start with market open.
    function setPrice(address token, uint256 price, uint256 conf) public onlyRole(KEEPER_ROLE) {
        if (price == 0 || price > type(uint128).max || conf > price) revert InvalidPrice();
        Feed storage f = _feeds[token];
        if (!f.supported) {
            f.supported = true;
            f.marketOpen = true;
        }
        f.price = uint128(price);
        f.conf = uint128(conf);
        f.updatedAt = uint64(block.timestamp);
        f.pegged = false;
        emit PriceUpdated(token, price, conf, uint64(block.timestamp));
    }

    /// @notice Batch version of {setPrice} for gas-efficient keeper updates.
    function setPrices(address[] calldata tokens, uint256[] calldata prices, uint256[] calldata confs)
        external
        onlyRole(KEEPER_ROLE)
    {
        if (tokens.length != prices.length || tokens.length != confs.length) revert LengthMismatch();
        for (uint256 i; i < tokens.length; ++i) {
            setPrice(tokens[i], prices[i], confs[i]);
        }
    }

    /// @notice Open or close the reference market for `token` (e.g. FX weekend close).
    function setMarketOpen(address token, bool open) external onlyRole(KEEPER_ROLE) {
        Feed storage f = _feeds[token];
        if (!f.supported) revert UnsupportedToken(token);
        f.marketOpen = open;
        emit MarketStatusChanged(token, open);
    }

    // ---------------------------------------------------------------------
    // Admin
    // ---------------------------------------------------------------------

    /// @notice Hard-peg `token` to `price` (e.g. USDC = 1e18). Pegged feeds are always fresh and open.
    function setPeg(address token, uint256 price) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (price == 0 || price > type(uint128).max) revert InvalidPrice();
        _feeds[token] = Feed({
            price: uint128(price),
            conf: 0,
            updatedAt: uint64(block.timestamp),
            marketOpen: true,
            supported: true,
            pegged: true
        });
        emit PegSet(token, price);
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    /// @inheritdoc IOracleAdapter
    function getPrice(address token) external view returns (PriceData memory d) {
        Feed memory f = _feeds[token];
        if (!f.supported) revert UnsupportedToken(token);
        if (f.pegged) {
            return PriceData({price: f.price, conf: 0, updatedAt: uint64(block.timestamp), marketOpen: true});
        }
        return PriceData({price: f.price, conf: f.conf, updatedAt: f.updatedAt, marketOpen: f.marketOpen});
    }

    /// @inheritdoc IOracleAdapter
    function isSupported(address token) external view returns (bool) {
        return _feeds[token].supported;
    }

    /// @notice Whether `token` is hard-pegged.
    function isPegged(address token) external view returns (bool) {
        return _feeds[token].pegged;
    }
}
