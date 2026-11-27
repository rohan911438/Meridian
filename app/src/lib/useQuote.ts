"use client";

import { useReadContract } from "wagmi";
import { poolAbi } from "./generated";
import { ADDR, TOKENS, type TokenKey } from "./tokens";
import { ERROR_COPY } from "./useExecute";
import { BaseError, ContractFunctionRevertedError } from "viem";
import { useTradeCap, capMessage } from "./useTradeCap";
import { useOracleHeal } from "./useOracleHeal";

export type QuoteView = {
  amountOut: bigint;
  out: number;
  usdIn: number;
  feeUsd: number;
  rate: number; // tokenOut per tokenIn
  midRate: number;
  spread: { base: number; closed: number; confidence: number; stale: number; skew: number; total: number };
  marketOpenIn: boolean;
  marketOpenOut: boolean;
};

export function useQuote(from: TokenKey, to: TokenKey, amountIn: bigint) {
  const enabled = from !== to && amountIn > 0n;
  const q = useReadContract({
    address: ADDR.pool,
    abi: poolAbi,
    functionName: "quote",
    args: [TOKENS[from].address, TOKENS[to].address, amountIn],
    query: { enabled, refetchInterval: 10_000 },
  });

  let view: QuoteView | undefined;
  if (q.data && enabled) {
    const d = q.data as {
      amountOut: bigint;
      priceIn: bigint;
      priceOut: bigint;
      usdIn: bigint;
      feeUsd: bigint;
      marketOpenIn: boolean;
      marketOpenOut: boolean;
      spread: Record<string, bigint>;
    };
    const inN = Number(amountIn) / 10 ** TOKENS[from].decimals;
    const out = Number(d.amountOut) / 10 ** TOKENS[to].decimals;
    view = {
      amountOut: d.amountOut,
      out,
      usdIn: Number(d.usdIn) / 1e18,
      feeUsd: Number(d.feeUsd) / 1e18,
      rate: inN ? out / inN : 0,
      midRate: Number(d.priceIn) / Number(d.priceOut),
      spread: {
        base: Number(d.spread.base),
        closed: Number(d.spread.closed),
        confidence: Number(d.spread.confidence),
        stale: Number(d.spread.stale),
        skew: Number(d.spread.skew),
        total: Number(d.spread.total),
      },
      marketOpenIn: d.marketOpenIn,
      marketOpenOut: d.marketOpenOut,
    };
  }

  let error: string | undefined;
  let errorName: string | undefined;
  if (q.error) {
    const e = q.error as unknown;
    if (e instanceof BaseError) {
      const r = e.walk((x) => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null;
      errorName = r?.data?.errorName;
      error = errorName ? ERROR_COPY[errorName] ?? errorName : "Couldn't load a quote. Retrying…";
    } else error = "Quote unavailable";
  }
  // Stale oracle: ask the server keeper to refresh, and show "refreshing" instead of an error meanwhile.
  const healing = useOracleHeal(enabled ? errorName : undefined, q.refetch);
  if (healing) error = undefined;

  const cap = useTradeCap(ADDR.risk, TOKENS[from].address, TOKENS[to].address, view?.marketOpenIn, view?.marketOpenOut);
  const tooLarge = !!view && cap !== undefined && view.usdIn > cap;
  if (tooLarge && !error) error = capMessage(cap!, !!(view!.marketOpenIn && view!.marketOpenOut));

  return { quote: view, error, tooLarge, healing, isLoading: (q.isLoading || healing) && enabled, refetch: q.refetch };
}
