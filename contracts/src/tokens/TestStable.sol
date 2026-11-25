// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title TestStable
/// @notice TESTNET-ONLY mintable token used to simulate currency stablecoins (mUSDC, mEURC, mMXN, mBRL).
///         Not affiliated with any real issuer. Has a rate-limited public faucet so judges can try the demo.
contract TestStable is ERC20, Ownable {
    uint8 private immutable _decimals;

    /// @notice Max tokens (in base units) any address can claim from the faucet per window.
    uint256 public immutable faucetLimit;
    /// @notice Faucet window length.
    uint256 public constant FAUCET_WINDOW = 1 days;

    struct FaucetState {
        uint64 windowStart;
        uint192 claimed;
    }

    mapping(address => FaucetState) public faucetState;

    event FaucetClaimed(address indexed to, uint256 amount);

    error FaucetLimitExceeded(uint256 requested, uint256 remaining);

    constructor(string memory name_, string memory symbol_, uint8 decimals_, uint256 faucetLimitWholeTokens)
        ERC20(name_, symbol_)
        Ownable(msg.sender)
    {
        _decimals = decimals_;
        faucetLimit = faucetLimitWholeTokens * 10 ** decimals_;
    }

    function decimals() public view override returns (uint8) {
        return _decimals;
    }

    /// @notice Owner mint, used by deploy/demo scripts to seed balances.
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }

    /// @notice Public faucet. Anyone can mint up to `faucetLimit` per `FAUCET_WINDOW`.
    function faucet(uint256 amount) external {
        FaucetState memory s = faucetState[msg.sender];
        if (block.timestamp >= uint256(s.windowStart) + FAUCET_WINDOW) {
            s.windowStart = uint64(block.timestamp);
            s.claimed = 0;
        }
        uint256 remaining = faucetLimit - s.claimed;
        if (amount > remaining) revert FaucetLimitExceeded(amount, remaining);
        s.claimed += uint192(amount);
        faucetState[msg.sender] = s;
        _mint(msg.sender, amount);
        emit FaucetClaimed(msg.sender, amount);
    }

    /// @notice Remaining faucet allowance for `account` in the current window.
    function faucetRemaining(address account) external view returns (uint256) {
        FaucetState memory s = faucetState[account];
        if (block.timestamp >= uint256(s.windowStart) + FAUCET_WINDOW) return faucetLimit;
        return faucetLimit - s.claimed;
    }
}
