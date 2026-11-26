"use client";

import { useReadContracts } from "wagmi";
import { riskAbi } from "./generated";

type Cfg = { maxTradeUsdOpen: bigint; maxTradeUsdClosed: bigint };

/**
 * The pool's per-trade USD cap for a pair, read from RiskConfig: the tighter of the two legs,
 * each using its open or closed limit. Lets the UI say "too large" before the wallet ever opens,
 * instead of letting the swap revert with TradeTooLarge.
 */
export function useTradeCap(
  risk: `0x${string}`,
  tokenIn: `0x${string}`,
  tokenOut: `0x${string}`,
  openIn: boolean | undefined,
  openOut: boolean | undefined,
) {
  const { data } = useReadContracts({
    contracts: [
      { address: risk, abi: riskAbi, functionName: "assetConfig", args: [tokenIn] },
      { address: risk, abi: riskAbi, functionName: "assetConfig", args: [tokenOut] },
    ],
    query: { enabled: openIn !== undefined, staleTime: 60_000 },
  });
  if (!data || openIn === undefined || openOut === undefined) return undefined;
  const a = data[0].result as Cfg | undefined;
  const b = data[1].result as Cfg | undefined;
  if (!a || !b) return undefined;
  const lim = (c: Cfg, open: boolean) => Number(open ? c.maxTradeUsdOpen : c.maxTradeUsdClosed) / 1e18;
  const caps = [lim(a, openIn), lim(b, openOut)].filter((x) => x > 0);
  return caps.length ? Math.min(...caps) : undefined;
}

export function capMessage(limit: number, open: boolean) {
  const usd = limit.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  return open
    ? `That's above the ${usd} per-trade limit. Try a smaller amount.`
    : `While the market is closed, trades are capped at ${usd}. Try a smaller amount, or come back when it opens.`;
}
