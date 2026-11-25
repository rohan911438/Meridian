// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {ERC4626} from "@openzeppelin/contracts/token/ERC20/extensions/ERC4626.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {IOracleAdapter} from "./interfaces/IOracleAdapter.sol";
import {RiskConfig} from "./RiskConfig.sol";

/// @title MeridianPool
/// @notice The user-owned FX desk of Base. Holds a multi-currency inventory and quotes swaps at the oracle
///         mid price plus an honest, dynamic spread. LPs deposit USDC (ERC-4626) and own the inventory, so the
///         spread accrues to them.
/// @dev Spread = base + closed-market premium + confidence premium + staleness premium + inventory-skew
///      premium, clamped to the global max. All rounding favors the pool.
contract MeridianPool is ERC4626, ReentrancyGuard {
    using SafeERC20 for IERC20;
    using Math for uint256;

    uint256 internal constant BPS = 10_000;
    uint256 internal constant WAD = 1e18;

    IOracleAdapter public immutable oracle;
    RiskConfig public immutable risk;

    /// @notice Per-component explanation of a quoted spread, in basis points.
    struct SpreadBreakdown {
        uint256 base;
        uint256 closed;
        uint256 confidence;
        uint256 stale;
        uint256 skew;
        uint256 total;
    }

    /// @notice Full result of a quote.
    struct Quote {
        uint256 amountOut;
        uint256 priceIn;
        uint256 priceOut;
        uint256 usdIn;
        uint256 feeUsd;
        uint256 protocolFee; // in tokenIn units
        bool marketOpenIn;
        bool marketOpenOut;
        SpreadBreakdown spread;
    }

    struct PricedAsset {
        RiskConfig.AssetConfig cfg;
        IOracleAdapter.PriceData data;
        uint256 age;
        uint256 confBps;
        uint8 decimals;
    }

    event Swap(
        address indexed trader,
        address indexed recipient,
        address indexed tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 amountOut,
        uint256 priceIn,
        uint256 priceOut,
        uint256 spreadBps,
        uint256 protocolFee
    );

    error Paused();
    error SameToken();
    error ZeroAmount();
    error AssetDisabled(address token);
    error StalePrice(address token, uint256 age, uint256 maxAge);
    error ConfidenceTooWide(address token, uint256 confBps, uint256 maxConfBps);
    error SlippageExceeded(uint256 amountOut, uint256 minAmountOut);
    error TradeTooLarge(uint256 usdIn, uint256 limit);
    error ExposureExceeded(address token, uint256 exposureUsd, uint256 limit);
    error InsufficientLiquidity(address token, uint256 needed, uint256 available);
    error ZeroRecipient();
    error NavUnavailable(address token);
    error NotRequestOwner();
    error RequestNotReady(uint256 claimableAt);
    error RequestAlreadySettled();
    error InsufficientUsdc(uint256 needed, uint256 available);

    /// @notice A queued redemption. Shares are escrowed in the pool until claimed or cancelled.
    struct WithdrawRequest {
        address owner;
        uint64 claimableAt;
        bool settled;
        uint256 shares;
    }

    WithdrawRequest[] public withdrawRequests;

    event WithdrawQueued(uint256 indexed id, address indexed owner, uint256 shares, uint256 claimableAt);
    event WithdrawClaimed(uint256 indexed id, address indexed owner, address receiver, uint256 assets, uint256 shares);
    event WithdrawCancelled(uint256 indexed id, address indexed owner, uint256 shares);

    constructor(IERC20 usdc_, IOracleAdapter oracle_, RiskConfig risk_)
        ERC20("Meridian Vault USDC", "mvUSDC")
        ERC4626(usdc_)
    {
        oracle = oracle_;
        risk = risk_;
    }

    // ---------------------------------------------------------------------
    // Swaps
    // ---------------------------------------------------------------------

    /// @notice Quote a swap without executing it. Reverts under the same conditions `swap` would
    ///         (stale/low-confidence oracle, disabled asset). Does not check size caps or inventory.
    function quote(address tokenIn, address tokenOut, uint256 amountIn) public view returns (Quote memory q) {
        if (tokenIn == tokenOut) revert SameToken();
        if (amountIn == 0) revert ZeroAmount();

        PricedAsset memory a = _priced(tokenIn, true);
        PricedAsset memory b = _priced(tokenOut, true);

        q.priceIn = a.data.price;
        q.priceOut = b.data.price;
        q.marketOpenIn = a.data.marketOpen;
        q.marketOpenOut = b.data.marketOpen;
        q.usdIn = amountIn.mulDiv(a.data.price, 10 ** a.decimals);

        SpreadBreakdown memory s;
        s.base = uint256(a.cfg.baseSpreadBps) + b.cfg.baseSpreadBps;
        s.closed = (a.data.marketOpen ? 0 : a.cfg.closedPremiumBps) + (b.data.marketOpen ? 0 : b.cfg.closedPremiumBps);
        s.confidence = (a.confBps * a.cfg.confMultiplier) / 100 + (b.confBps * b.cfg.confMultiplier) / 100;
        s.stale = _stalePremium(a) + _stalePremium(b);
        s.skew = _skewPremium(tokenOut, b, q.usdIn);
        uint256 sum = s.base + s.closed + s.confidence + s.stale + s.skew;
        uint256 maxSpread = risk.globalConfig().maxSpreadBps;
        s.total = sum > maxSpread ? maxSpread : sum;
        q.spread = s;

        q.feeUsd = q.usdIn.mulDiv(s.total, BPS, Math.Rounding.Ceil);
        uint256 usdOut = q.usdIn - q.feeUsd;
        q.amountOut = usdOut.mulDiv(10 ** b.decimals, b.data.price);
        q.protocolFee = amountIn.mulDiv(s.total * risk.globalConfig().protocolShareBps, BPS * BPS);
    }

    /// @notice Swap `amountIn` of `tokenIn` for at least `minAmountOut` of `tokenOut`, sent to `recipient`.
    function swap(address tokenIn, address tokenOut, uint256 amountIn, uint256 minAmountOut, address recipient)
        external
        nonReentrant
        returns (uint256 amountOut)
    {
        if (risk.paused()) revert Paused();
        if (recipient == address(0)) revert ZeroRecipient();
        Quote memory q = quote(tokenIn, tokenOut, amountIn);
        amountOut = q.amountOut;
        if (amountOut < minAmountOut) revert SlippageExceeded(amountOut, minAmountOut);

        _checkTradeSize(tokenIn, tokenOut, q);
        _checkExposure(tokenIn, amountIn - q.protocolFee, q.priceIn);

        uint256 available = IERC20(tokenOut).balanceOf(address(this));
        if (amountOut > available) revert InsufficientLiquidity(tokenOut, amountOut, available);

        IERC20(tokenIn).safeTransferFrom(msg.sender, address(this), amountIn);
        if (q.protocolFee > 0) {
            IERC20(tokenIn).safeTransfer(risk.globalConfig().feeRecipient, q.protocolFee);
        }
        IERC20(tokenOut).safeTransfer(recipient, amountOut);

        emit Swap(
            msg.sender,
            recipient,
            tokenIn,
            tokenOut,
            amountIn,
            amountOut,
            q.priceIn,
            q.priceOut,
            q.spread.total,
            q.protocolFee
        );
    }

    // ---------------------------------------------------------------------
    // Vault accounting
    // ---------------------------------------------------------------------

    /// @notice Pool NAV in USDC units, valued at oracle mid (no spread). Lenient: uses last known prices.
    function totalAssets() public view override returns (uint256) {
        uint256 usdcPrice = oracle.getPrice(asset()).price;
        return navUsd().mulDiv(10 ** IERC20Metadata(asset()).decimals(), usdcPrice);
    }

    // ---------------------------------------------------------------------
    // Vault: deposits & instant withdrawals
    // ---------------------------------------------------------------------

    /// @notice Deposits are disabled while paused.
    function maxDeposit(address) public view override returns (uint256) {
        return risk.paused() ? 0 : type(uint256).max;
    }

    /// @notice Mints are disabled while paused.
    function maxMint(address) public view override returns (uint256) {
        return risk.paused() ? 0 : type(uint256).max;
    }

    /// @notice Instant withdrawals are limited to USDC that can leave while keeping the USDC floor.
    function maxWithdraw(address owner_) public view override returns (uint256) {
        uint256 own = super.maxWithdraw(owner_);
        uint256 liquid = instantLiquidity();
        return own < liquid ? own : liquid;
    }

    /// @notice Share equivalent of {maxWithdraw}.
    function maxRedeem(address owner_) public view override returns (uint256) {
        uint256 own = balanceOf(owner_);
        uint256 liquidShares = previewWithdraw(instantLiquidity());
        return own < liquidShares ? own : liquidShares;
    }

    /// @notice USDC that can be withdrawn instantly while keeping USDC >= usdcFloorBps of NAV afterwards.
    /// @dev Solves (U - w) / (N - w) >= f  =>  w <= (U - fN) / (1 - f).
    function instantLiquidity() public view returns (uint256) {
        uint256 u = IERC20(asset()).balanceOf(address(this));
        uint256 n = totalAssets();
        uint256 f = risk.globalConfig().usdcFloorBps;
        uint256 floorAmt = n.mulDiv(f, BPS, Math.Rounding.Ceil);
        if (u <= floorAmt) return 0;
        return (u - floorAmt).mulDiv(BPS, BPS - f);
    }

    function deposit(uint256 assets, address receiver) public override nonReentrant returns (uint256) {
        _requireFreshNav();
        return super.deposit(assets, receiver);
    }

    function mint(uint256 shares, address receiver) public override nonReentrant returns (uint256) {
        _requireFreshNav();
        return super.mint(shares, receiver);
    }

    function withdraw(uint256 assets, address receiver, address owner_)
        public
        override
        nonReentrant
        returns (uint256)
    {
        _requireFreshNav();
        return super.withdraw(assets, receiver, owner_);
    }

    function redeem(uint256 shares, address receiver, address owner_)
        public
        override
        nonReentrant
        returns (uint256)
    {
        _requireFreshNav();
        return super.redeem(shares, receiver, owner_);
    }

    // ---------------------------------------------------------------------
    // Vault: withdrawal queue (used when the USDC floor blocks instant exits)
    // ---------------------------------------------------------------------

    /// @notice Escrow `shares` and queue a redemption claimable after the cooldown.
    function requestRedeem(uint256 shares) external nonReentrant returns (uint256 id) {
        if (shares == 0) revert ZeroAmount();
        _transfer(msg.sender, address(this), shares);
        uint64 claimableAt = uint64(block.timestamp + risk.globalConfig().withdrawCooldown);
        id = withdrawRequests.length;
        withdrawRequests.push(
            WithdrawRequest({owner: msg.sender, claimableAt: claimableAt, settled: false, shares: shares})
        );
        emit WithdrawQueued(id, msg.sender, shares, claimableAt);
    }

    /// @notice Redeem a matured request at the current share price. Ignores the USDC floor.
    function claimRedeem(uint256 id, address receiver) external nonReentrant returns (uint256 assets) {
        WithdrawRequest storage r = withdrawRequests[id];
        if (r.owner != msg.sender) revert NotRequestOwner();
        if (r.settled) revert RequestAlreadySettled();
        if (block.timestamp < r.claimableAt) revert RequestNotReady(r.claimableAt);
        _requireFreshNav();
        assets = previewRedeem(r.shares);
        uint256 available = IERC20(asset()).balanceOf(address(this));
        if (assets > available) revert InsufficientUsdc(assets, available);
        r.settled = true;
        _withdraw(address(this), receiver, address(this), assets, r.shares);
        emit WithdrawClaimed(id, msg.sender, receiver, assets, r.shares);
    }

    /// @notice Cancel a pending request and return the escrowed shares.
    function cancelRedeem(uint256 id) external nonReentrant {
        WithdrawRequest storage r = withdrawRequests[id];
        if (r.owner != msg.sender) revert NotRequestOwner();
        if (r.settled) revert RequestAlreadySettled();
        r.settled = true;
        _transfer(address(this), msg.sender, r.shares);
        emit WithdrawCancelled(id, msg.sender, r.shares);
    }

    function withdrawRequestCount() external view returns (uint256) {
        return withdrawRequests.length;
    }

    /// @notice Pool NAV in USD (1e18), valued at oracle mid using last known prices.
    function navUsd() public view returns (uint256 total) {
        address[] memory list = risk.assets();
        for (uint256 i; i < list.length; ++i) {
            total += _valueUsd(list[i]);
        }
    }

    /// @notice USD value (1e18) of the pool's balance of `token`.
    function valueUsd(address token) external view returns (uint256) {
        return _valueUsd(token);
    }

    // ---------------------------------------------------------------------
    // Internal: pricing
    // ---------------------------------------------------------------------

    function _priced(address token, bool strict) internal view returns (PricedAsset memory p) {
        p.cfg = risk.assetConfig(token);
        if (!p.cfg.enabled) revert AssetDisabled(token);
        p.data = oracle.getPrice(token);
        p.age = block.timestamp > p.data.updatedAt ? block.timestamp - p.data.updatedAt : 0;
        p.confBps = p.data.conf.mulDiv(BPS, p.data.price, Math.Rounding.Ceil);
        p.decimals = IERC20Metadata(token).decimals();
        if (strict) {
            uint256 maxAge = p.data.marketOpen ? p.cfg.maxAgeOpen : p.cfg.maxAgeClosed;
            if (p.age > maxAge) revert StalePrice(token, p.age, maxAge);
            if (p.confBps > p.cfg.maxConfBps) revert ConfidenceTooWide(token, p.confBps, p.cfg.maxConfBps);
        }
    }

    /// @dev Staleness premium only applies while the market is open; when closed, the closed premium
    ///      already prices in the absence of fresh data.
    function _stalePremium(PricedAsset memory p) internal pure returns (uint256) {
        if (!p.data.marketOpen || p.age <= p.cfg.staleKneeAge) return 0;
        return ((p.age - p.cfg.staleKneeAge) * p.cfg.stalePremiumBpsPerHour) / 1 hours;
    }

    /// @dev Premium grows linearly from 0 to maxSkewPremiumBps as tokenOut's post-trade value falls from its
    ///      target share of NAV to zero. Uses the pre-spread trade size (value-neutral approximation).
    function _skewPremium(address tokenOut, PricedAsset memory b, uint256 usdIn) internal view returns (uint256) {
        if (b.cfg.maxSkewPremiumBps == 0 || b.cfg.targetWeightBps == 0) return 0;
        uint256 nav = navUsd();
        if (nav == 0) return b.cfg.maxSkewPremiumBps;
        uint256 targetUsd = nav.mulDiv(b.cfg.targetWeightBps, BPS);
        uint256 currentUsd = _valueUsd(tokenOut);
        uint256 afterUsd = currentUsd > usdIn ? currentUsd - usdIn : 0;
        if (afterUsd >= targetUsd) return 0;
        return uint256(b.cfg.maxSkewPremiumBps).mulDiv(targetUsd - afterUsd, targetUsd, Math.Rounding.Ceil);
    }

    function _valueUsd(address token) internal view returns (uint256) {
        uint256 bal = IERC20(token).balanceOf(address(this));
        if (bal == 0) return 0;
        IOracleAdapter.PriceData memory d = oracle.getPrice(token);
        return bal.mulDiv(d.price, 10 ** IERC20Metadata(token).decimals());
    }

    /// @dev Reverts if any held asset's price is beyond its hard staleness limit, so nobody can enter or
    ///      exit the vault against a stale NAV.
    function _requireFreshNav() internal view {
        address[] memory list = risk.assets();
        for (uint256 i; i < list.length; ++i) {
            address t = list[i];
            if (IERC20(t).balanceOf(address(this)) == 0) continue;
            RiskConfig.AssetConfig memory c = risk.assetConfig(t);
            IOracleAdapter.PriceData memory d = oracle.getPrice(t);
            uint256 age = block.timestamp > d.updatedAt ? block.timestamp - d.updatedAt : 0;
            uint256 maxAge = d.marketOpen ? c.maxAgeOpen : c.maxAgeClosed;
            if (age > maxAge) revert NavUnavailable(t);
        }
    }

    function _checkTradeSize(address tokenIn, address tokenOut, Quote memory q) internal view {
        RiskConfig.AssetConfig memory ci = risk.assetConfig(tokenIn);
        RiskConfig.AssetConfig memory co = risk.assetConfig(tokenOut);
        uint256 li = q.marketOpenIn ? ci.maxTradeUsdOpen : ci.maxTradeUsdClosed;
        uint256 lo = q.marketOpenOut ? co.maxTradeUsdOpen : co.maxTradeUsdClosed;
        uint256 limit = li < lo ? li : lo;
        if (q.usdIn > limit) revert TradeTooLarge(q.usdIn, limit);
    }

    function _checkExposure(address tokenIn, uint256 netIn, uint256 priceIn) internal view {
        uint256 limit = risk.assetConfig(tokenIn).maxExposureUsd;
        uint256 bal = IERC20(tokenIn).balanceOf(address(this)) + netIn;
        uint256 exposure = bal.mulDiv(priceIn, 10 ** IERC20Metadata(tokenIn).decimals());
        if (exposure > limit) revert ExposureExceeded(tokenIn, exposure, limit);
    }

    /// @dev Virtual shares offset to neutralize the first-depositor inflation attack.
    function _decimalsOffset() internal pure override returns (uint8) {
        return 6;
    }
}
