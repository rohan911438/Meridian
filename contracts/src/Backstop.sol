// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/// @title Backstop
/// @notice `$MRD` stakers are first-loss capital for the Meridian vault. In return they earn the protocol's
///         share of every swap spread, paid in the traded currencies.
/// @dev Share-based staking: slashing reduces `totalStaked` while shares stay constant, so losses are
///      socialized pro rata with no loops. Fees arrive as plain transfers and are picked up by `sync()`.
contract Backstop is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;
    using Math for uint256;

    uint256 internal constant ACC = 1e36;
    uint256 internal constant BPS = 10_000;
    uint16 public constant MAX_SLASH_LIMIT_BPS = 5000;
    uint32 public constant MAX_COOLDOWN = 30 days;

    IERC20 public immutable stakeToken;

    uint256 public totalShares;
    uint256 public totalStaked;
    uint16 public maxSlashBps;
    uint32 public cooldown;

    mapping(address => uint256) public sharesOf;

    struct UnstakeRequest {
        uint256 shares;
        uint64 unlockAt;
    }

    mapping(address => UnstakeRequest) public unstakeRequests;

    address[] internal _rewardTokens;
    mapping(address => bool) public isRewardToken;
    mapping(address => uint256) public accPerShare; // token => accumulated reward per share (1e36)
    mapping(address => uint256) public accounted; // token => balance already distributed or owed
    mapping(address => mapping(address => uint256)) public rewardDebt; // user => token => debt
    mapping(address => mapping(address => uint256)) public owed; // user => token => claimable

    event Staked(address indexed user, uint256 amount, uint256 shares);
    event UnstakeRequested(address indexed user, uint256 shares, uint256 unlockAt);
    event Unstaked(address indexed user, uint256 amount, uint256 shares);
    event RewardsClaimed(address indexed user, address indexed token, uint256 amount);
    event RewardsDistributed(address indexed token, uint256 amount);
    event LossCovered(uint256 amount, address indexed recipient, bytes32 indexed incidentId);
    event RewardTokenAdded(address indexed token);
    event ParamsUpdated(uint16 maxSlashBps, uint32 cooldown);

    error ZeroAmount();
    error InsufficientShares();
    error CooldownActive(uint256 unlockAt);
    error NoRequest();
    error SlashTooLarge(uint256 amount, uint256 limit);
    error OutOfBounds();
    error InvalidToken();

    constructor(IERC20 stakeToken_, address owner_, uint16 maxSlashBps_, uint32 cooldown_) Ownable(owner_) {
        stakeToken = stakeToken_;
        _setParams(maxSlashBps_, cooldown_);
    }

    // ---------------------------------------------------------------------
    // Staking
    // ---------------------------------------------------------------------

    /// @notice Stake `amount` MRD and receive backstop shares.
    function stake(uint256 amount) external nonReentrant returns (uint256 shares) {
        if (amount == 0) revert ZeroAmount();
        _sync();
        _settle(msg.sender);
        shares = totalShares == 0 || totalStaked == 0 ? amount : amount.mulDiv(totalShares, totalStaked);
        if (shares == 0) revert ZeroAmount();
        stakeToken.safeTransferFrom(msg.sender, address(this), amount);
        totalShares += shares;
        totalStaked += amount;
        sharesOf[msg.sender] += shares;
        _resetDebt(msg.sender);
        emit Staked(msg.sender, amount, shares);
    }

    /// @notice Start the cooldown for `shares`. Shares keep earning fees and stay slashable until withdrawn.
    function requestUnstake(uint256 shares) external {
        if (shares == 0) revert ZeroAmount();
        if (shares > sharesOf[msg.sender]) revert InsufficientShares();
        uint64 unlockAt = uint64(block.timestamp + cooldown);
        unstakeRequests[msg.sender] = UnstakeRequest({shares: shares, unlockAt: unlockAt});
        emit UnstakeRequested(msg.sender, shares, unlockAt);
    }

    /// @notice Withdraw MRD for a matured unstake request, at the current (possibly slashed) share value.
    function unstake() external nonReentrant returns (uint256 amount) {
        UnstakeRequest memory r = unstakeRequests[msg.sender];
        if (r.shares == 0) revert NoRequest();
        if (block.timestamp < r.unlockAt) revert CooldownActive(r.unlockAt);
        uint256 shares = r.shares > sharesOf[msg.sender] ? sharesOf[msg.sender] : r.shares;
        delete unstakeRequests[msg.sender];
        _sync();
        _settle(msg.sender);
        amount = shares.mulDiv(totalStaked, totalShares);
        sharesOf[msg.sender] -= shares;
        totalShares -= shares;
        totalStaked -= amount;
        _resetDebt(msg.sender);
        stakeToken.safeTransfer(msg.sender, amount);
        emit Unstaked(msg.sender, amount, shares);
    }

    /// @notice Claim all accrued fee rewards.
    function claim() external nonReentrant {
        _sync();
        _settle(msg.sender);
        for (uint256 i; i < _rewardTokens.length; ++i) {
            address t = _rewardTokens[i];
            uint256 amt = owed[msg.sender][t];
            if (amt == 0) continue;
            // per-user flooring can over-credit by 1 wei; never pay more than was actually distributed
            if (amt > accounted[t]) amt = accounted[t];
            owed[msg.sender][t] = 0;
            accounted[t] -= amt;
            IERC20(t).safeTransfer(msg.sender, amt);
            emit RewardsClaimed(msg.sender, t, amt);
        }
    }

    /// @notice Distribute any newly received fees to current stakers.
    function sync() external {
        _sync();
    }

    // ---------------------------------------------------------------------
    // Owner (guardian multisig on mainnet)
    // ---------------------------------------------------------------------

    /// @notice Use staked MRD to cover a vault loss. Capped at `maxSlashBps` of the stake per incident.
    ///         On mainnet the recipient is a recapitalization module that sells MRD for the lost assets.
    function coverLoss(uint256 amount, address recipient, bytes32 incidentId) external onlyOwner nonReentrant {
        uint256 limit = totalStaked.mulDiv(maxSlashBps, BPS);
        if (amount > limit) revert SlashTooLarge(amount, limit);
        totalStaked -= amount;
        stakeToken.safeTransfer(recipient, amount);
        emit LossCovered(amount, recipient, incidentId);
    }

    function addRewardToken(address token) external onlyOwner {
        if (token == address(stakeToken) || token == address(0) || isRewardToken[token]) revert InvalidToken();
        isRewardToken[token] = true;
        _rewardTokens.push(token);
        emit RewardTokenAdded(token);
    }

    function setParams(uint16 maxSlashBps_, uint32 cooldown_) external onlyOwner {
        _setParams(maxSlashBps_, cooldown_);
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    function rewardTokens() external view returns (address[] memory) {
        return _rewardTokens;
    }

    /// @notice MRD value of `user`'s shares.
    function stakedBalance(address user) public view returns (uint256) {
        return totalShares == 0 ? 0 : sharesOf[user].mulDiv(totalStaked, totalShares);
    }

    /// @notice Claimable rewards for `user` in `token`, including fees not yet synced.
    function pendingRewards(address user, address token) external view returns (uint256) {
        uint256 acc = accPerShare[token];
        if (totalShares > 0) {
            uint256 fresh = IERC20(token).balanceOf(address(this)) - accounted[token];
            acc += fresh.mulDiv(ACC, totalShares);
        }
        return owed[user][token] + sharesOf[user].mulDiv(acc, ACC) - rewardDebt[user][token];
    }

    // ---------------------------------------------------------------------
    // Internal
    // ---------------------------------------------------------------------

    function _sync() internal {
        if (totalShares == 0) return; // fees wait until someone stakes
        for (uint256 i; i < _rewardTokens.length; ++i) {
            address t = _rewardTokens[i];
            uint256 fresh = IERC20(t).balanceOf(address(this)) - accounted[t];
            if (fresh == 0) continue;
            uint256 inc = fresh.mulDiv(ACC, totalShares);
            if (inc == 0) continue;
            accPerShare[t] += inc;
            // account only what is actually distributable to avoid rounding drift
            accounted[t] += inc.mulDiv(totalShares, ACC);
            emit RewardsDistributed(t, fresh);
        }
    }

    function _settle(address user) internal {
        uint256 s = sharesOf[user];
        for (uint256 i; i < _rewardTokens.length; ++i) {
            address t = _rewardTokens[i];
            uint256 accrued = s.mulDiv(accPerShare[t], ACC);
            uint256 debt = rewardDebt[user][t];
            if (accrued > debt) owed[user][t] += accrued - debt;
            rewardDebt[user][t] = accrued;
        }
    }

    function _resetDebt(address user) internal {
        uint256 s = sharesOf[user];
        for (uint256 i; i < _rewardTokens.length; ++i) {
            address t = _rewardTokens[i];
            rewardDebt[user][t] = s.mulDiv(accPerShare[t], ACC);
        }
    }

    function _setParams(uint16 maxSlashBps_, uint32 cooldown_) internal {
        if (maxSlashBps_ > MAX_SLASH_LIMIT_BPS || cooldown_ > MAX_COOLDOWN) revert OutOfBounds();
        maxSlashBps = maxSlashBps_;
        cooldown = cooldown_;
        emit ParamsUpdated(maxSlashBps_, cooldown_);
    }
}
