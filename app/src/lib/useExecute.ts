"use client";

import { useCallback, useState } from "react";
import { useAccount, usePublicClient, useWalletClient } from "wagmi";
import { encodeFunctionData, type Abi, BaseError, ContractFunctionRevertedError } from "viem";
import { eip5792Actions } from "viem/experimental";
import { PAYMASTER_URL } from "./wagmi";

export type Call = {
  address: `0x${string}`;
  abi: Abi;
  functionName: string;
  args?: readonly unknown[];
};

export type ExecState =
  | { status: "idle" }
  | { status: "pending"; label: string }
  | { status: "success"; label: string; hashes: `0x${string}`[] }
  | { status: "error"; label: string; message: string };

/** Human-readable error from a viem error. */
export function explainError(e: unknown): string {
  if (e instanceof BaseError) {
    const revert = e.walk((x) => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null;
    const name = revert?.data?.errorName;
    if (name) return ERROR_COPY[name] ?? name;
    if (/rejected|denied/i.test(e.shortMessage)) return "You cancelled the request in your wallet.";
    return e.shortMessage;
  }
  return e instanceof Error ? e.message : String(e);
}

export const ERROR_COPY: Record<string, string> = {
  StalePrice: "The oracle price is too old to trade safely. Meridian refuses to fill on stale data.",
  ConfidenceTooWide: "Oracle confidence is too wide right now. Meridian won't quote outside safe bounds.",
  TradeTooLarge: "That trade is above the size cap for current market hours. Try a smaller amount.",
  InsufficientLiquidity: "The pool doesn't hold enough of that currency right now. Try a smaller amount.",
  ExposureExceeded: "The vault is at its exposure limit for that currency.",
  SlippageExceeded: "The price moved beyond your slippage setting. Refresh the quote and try again.",
  Paused: "Meridian is paused by the guardian. Withdrawals still work.",
  NavUnavailable: "Vault NAV is temporarily unavailable because an oracle is stale.",
  ERC4626ExceededMaxWithdraw: "That's above instant liquidity. Use the withdrawal queue instead.",
  FaucetLimitExceeded: "You've hit today's faucet limit for this token.",
  CooldownActive: "Your unstake cooldown is still running.",
  ERC20InsufficientBalance: "Insufficient token balance.",
};

/**
 * Executes one or more contract calls.
 * - Smart Wallet (EIP-5792): one confirmation for the whole batch, gas sponsored by the paymaster if configured.
 * - Other wallets: sends each call in order and waits for each receipt.
 */
export function useExecute() {
  const { address } = useAccount();
  const { data: walletClient } = useWalletClient();
  const publicClient = usePublicClient();
  const [state, setState] = useState<ExecState>({ status: "idle" });

  const execute = useCallback(
    async (calls: Call[], label: string) => {
      if (!walletClient || !publicClient || !address) {
        setState({ status: "error", label, message: "Connect a wallet first." });
        return null;
      }
      setState({ status: "pending", label });
      try {
        const wc = walletClient.extend(eip5792Actions());
        let batch = false;
        let sponsored = false;
        try {
          const caps = (await wc.getCapabilities({ account: address })) as Record<number, Record<string, { supported?: boolean }>>;
          const c = caps?.[publicClient.chain.id] ?? {};
          batch = c.atomicBatch?.supported === true;
          sponsored = c.paymasterService?.supported === true && !!PAYMASTER_URL;
        } catch {
          batch = false;
        }

        let hashes: `0x${string}`[] = [];
        if (batch) {
          const id = await wc.sendCalls({
            account: address,
            chain: publicClient.chain,
            calls: calls.map((c) => ({
              to: c.address,
              data: encodeFunctionData({ abi: c.abi, functionName: c.functionName, args: c.args ?? [] }),
            })),
            capabilities: sponsored ? { paymasterService: { url: PAYMASTER_URL } } : undefined,
          });
          for (let i = 0; i < 120; i++) {
            const s = await wc.getCallsStatus({ id });
            if (s.status === "CONFIRMED") {
              hashes = (s.receipts ?? []).map((r) => r.transactionHash);
              if ((s.receipts ?? []).some((r) => r.status !== "success")) throw new Error("Transaction reverted");
              break;
            }
            await new Promise((r) => setTimeout(r, 1000));
          }
        } else {
          for (const c of calls) {
            await publicClient.simulateContract({ ...c, args: c.args ?? [], account: address } as never);
            const h = await walletClient.writeContract({ ...c, args: c.args ?? [], account: address, chain: publicClient.chain } as never);
            const r = await publicClient.waitForTransactionReceipt({ hash: h });
            if (r.status !== "success") throw new Error("Transaction reverted");
            hashes.push(h);
          }
        }
        setState({ status: "success", label, hashes });
        return hashes;
      } catch (e) {
        setState({ status: "error", label, message: explainError(e) });
        return null;
      }
    },
    [walletClient, publicClient, address],
  );

  return { execute, state, reset: () => setState({ status: "idle" }) };
}
