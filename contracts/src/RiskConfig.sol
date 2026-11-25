// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @title RiskConfig
/// @notice Single source of truth for Meridian's per-asset risk parameters and global settings.
/// @dev Every setter enforces hard bounds in code, so even a compromised owner cannot set abusive values
///      (e.g. a 50% spread). Owner is intended to be a timelocked multisig on mainnet. A separate guardian
///      can only pause.
contract RiskConfig is Ownable2Step {
    // ---------------------------------------------------------------------
    // Hard bounds
    // ---------------------------------------------------------------------
    uint16 public constant MAX_BASE_SPREAD_BPS = 200; // 2%
    uint16 public constant MAX_CLOSED_PREMIUM_BPS = 500; // 5%
    uint16 public constant MAX_STALE_PREMIUM_PER_HOUR_BPS = 200;
    uint16 public constant MAX_CONF_LIMIT_BPS = 500; // conf/price above 5% is never acceptable
    uint16 public constant MAX_CONF_MULTIPLIER = 1000; // 10x (expressed in percent: 100 = 1x)
    uint16 public constant MAX_SKEW_PREMIUM_BPS = 300;
    uint16 public constant MAX_SPREAD_LIMIT_BPS = 1000; // global clamp can never exceed 10%
    uint16 public constant MAX_PROTOCOL_SHARE_BPS = 3000; // protocol never takes more than 30% of fees
    uint16 public constant MAX_USDC_FLOOR_BPS = 5000;
    uint32 public constant MAX_WITHDRAW_COOLDOWN = 7 days;
    uint32 public constant MAX_AGE_LIMIT = 7 days;
    uint16 public constant BPS = 10_000;

    struct AssetConfig {
        bool enabled;
        /// @dev Base half-spread contributed by this asset on each side of a trade.
        uint16 baseSpreadBps;
        /// @dev Added when this asset's reference market is closed.
        uint16 closedPremiumBps;
        /// @dev Added per hour of price age beyond `staleKneeAge`.
        uint16 stalePremiumBpsPerHour;
        /// @dev Swaps revert if conf/price exceeds this.
        uint16 maxConfBps;
        /// @dev Spread added = confBps * confMultiplier / 100.
        uint16 confMultiplier;
        /// @dev Target share of pool NAV.
        uint16 targetWeightBps;
        /// @dev Max premium charged when buying this asset drains it below target.
        uint16 maxSkewPremiumBps;
        /// @dev Hard staleness limit while the market is open / closed.
        uint32 maxAgeOpen;
        uint32 maxAgeClosed;
        /// @dev Age after which the stale premium starts accruing.
        uint32 staleKneeAge;
        /// @dev Max USD value (1e18) the pool may hold of this asset.
        uint128 maxExposureUsd;
        /// @dev Max USD value (1e18) per trade while open / closed.
        uint128 maxTradeUsdOpen;
        uint128 maxTradeUsdClosed;
    }

    struct GlobalConfig {
        uint16 maxSpreadBps;
        uint16 protocolShareBps;
        uint16 usdcFloorBps;
        uint32 withdrawCooldown;
        address feeRecipient;
        bool paused;
    }

    mapping(address => AssetConfig) internal _assets;
    address[] internal _assetList;
    mapping(address => bool) public isListed;
    GlobalConfig internal _global;
    address public guardian;

    event AssetConfigUpdated(address indexed asset, AssetConfig config);
    event GlobalConfigUpdated(GlobalConfig config);
    event Paused(address indexed by);
    event Unpaused(address indexed by);
    event GuardianUpdated(address indexed guardian);

    error OutOfBounds(string field);
    error WeightsExceed(uint256 total);
    error NotGuardianOrOwner();
    error ZeroAddress();

    constructor(address owner_, address feeRecipient_, address guardian_) Ownable(owner_) {
        if (feeRecipient_ == address(0)) revert ZeroAddress();
        guardian = guardian_;
        _global = GlobalConfig({
            maxSpreadBps: 300,
            protocolShareBps: 1500,
            usdcFloorBps: 2000,
            withdrawCooldown: 1 hours,
            feeRecipient: feeRecipient_,
            paused: false
        });
        emit GlobalConfigUpdated(_global);
        emit GuardianUpdated(guardian_);
    }

    // ---------------------------------------------------------------------
    // Owner
    // ---------------------------------------------------------------------

    /// @notice Create or update the config for `asset`. Lists the asset on first call.
    function setAssetConfig(address asset, AssetConfig calldata c) external onlyOwner {
        if (asset == address(0)) revert ZeroAddress();
        _validateAsset(c);
        if (!isListed[asset]) {
            isListed[asset] = true;
            _assetList.push(asset);
        }
        _assets[asset] = c;
        uint256 total = totalTargetWeightBps();
        if (total > BPS) revert WeightsExceed(total);
        emit AssetConfigUpdated(asset, c);
    }

    /// @notice Update global parameters. `paused` in the input is ignored; use pause()/unpause().
    function setGlobalConfig(GlobalConfig calldata g) external onlyOwner {
        if (g.maxSpreadBps == 0 || g.maxSpreadBps > MAX_SPREAD_LIMIT_BPS) revert OutOfBounds("maxSpreadBps");
        if (g.protocolShareBps > MAX_PROTOCOL_SHARE_BPS) revert OutOfBounds("protocolShareBps");
        if (g.usdcFloorBps > MAX_USDC_FLOOR_BPS) revert OutOfBounds("usdcFloorBps");
        if (g.withdrawCooldown > MAX_WITHDRAW_COOLDOWN) revert OutOfBounds("withdrawCooldown");
        if (g.feeRecipient == address(0)) revert ZeroAddress();
        bool p = _global.paused;
        _global = g;
        _global.paused = p;
        emit GlobalConfigUpdated(_global);
    }

    function setGuardian(address guardian_) external onlyOwner {
        guardian = guardian_;
        emit GuardianUpdated(guardian_);
    }

    function unpause() external onlyOwner {
        _global.paused = false;
        emit Unpaused(msg.sender);
    }

    // ---------------------------------------------------------------------
    // Guardian
    // ---------------------------------------------------------------------

    /// @notice Emergency stop. Callable by the guardian or the owner.
    function pause() external {
        if (msg.sender != guardian && msg.sender != owner()) revert NotGuardianOrOwner();
        _global.paused = true;
        emit Paused(msg.sender);
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    function assetConfig(address asset) external view returns (AssetConfig memory) {
        return _assets[asset];
    }

    function globalConfig() external view returns (GlobalConfig memory) {
        return _global;
    }

    function paused() external view returns (bool) {
        return _global.paused;
    }

    function assets() external view returns (address[] memory) {
        return _assetList;
    }

    function assetCount() external view returns (uint256) {
        return _assetList.length;
    }

    /// @notice Sum of target weights across enabled assets.
    function totalTargetWeightBps() public view returns (uint256 total) {
        for (uint256 i; i < _assetList.length; ++i) {
            AssetConfig storage c = _assets[_assetList[i]];
            if (c.enabled) total += c.targetWeightBps;
        }
    }

    /// @notice True when enabled target weights sum to exactly 100%.
    function weightsValid() external view returns (bool) {
        return totalTargetWeightBps() == BPS;
    }

    // ---------------------------------------------------------------------
    // Internal
    // ---------------------------------------------------------------------

    function _validateAsset(AssetConfig calldata c) internal pure {
        if (c.baseSpreadBps > MAX_BASE_SPREAD_BPS) revert OutOfBounds("baseSpreadBps");
        if (c.closedPremiumBps > MAX_CLOSED_PREMIUM_BPS) revert OutOfBounds("closedPremiumBps");
        if (c.stalePremiumBpsPerHour > MAX_STALE_PREMIUM_PER_HOUR_BPS) revert OutOfBounds("stalePremium");
        if (c.maxConfBps > MAX_CONF_LIMIT_BPS) revert OutOfBounds("maxConfBps");
        if (c.confMultiplier > MAX_CONF_MULTIPLIER) revert OutOfBounds("confMultiplier");
        if (c.targetWeightBps > BPS) revert OutOfBounds("targetWeightBps");
        if (c.maxSkewPremiumBps > MAX_SKEW_PREMIUM_BPS) revert OutOfBounds("maxSkewPremiumBps");
        if (c.maxAgeOpen == 0 || c.maxAgeOpen > MAX_AGE_LIMIT) revert OutOfBounds("maxAgeOpen");
        if (c.maxAgeClosed < c.maxAgeOpen || c.maxAgeClosed > MAX_AGE_LIMIT) revert OutOfBounds("maxAgeClosed");
        if (c.staleKneeAge > c.maxAgeOpen) revert OutOfBounds("staleKneeAge");
        if (c.maxTradeUsdClosed > c.maxTradeUsdOpen) revert OutOfBounds("maxTradeUsdClosed");
    }
}
