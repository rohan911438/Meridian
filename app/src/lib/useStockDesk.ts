"use client";

import { useReadContract, useReadContracts } from "wagmi";
import { BaseError, ContractFunctionRevertedError } from "viem";
import { equityOracleAbi, poolAbi } from "./generated";
import { STOCK_ADDR, STOCK_LIST, type SessionIdx, type StockKey } from "./stocks";
import { TOKENS } from "./tokens";
import { useTradeCap, capMessage } from "./useTradeCap";
import { ERROR_COPY } from "./useExecute";
import { useOracleHeal } from "./useOracleHeal";

export type StockState = {
  key: StockKey;
  price: number;
  confBps: number; // feed + gap + event, as the pool sees it
  updatedAt: number;
  marketOpen: boolean;
  gapBps: number;
  eventBps: number;
  frozen: boolean;
  valueUsd: number;
};

export type StockDesk = {
  session: SessionIdx;
  lastCloseAt: number;
  nextOpenAt: number;
  gapBps: number;
  gapPerSqrtHourBps: number;
  maxGapBps: number;
  navUsd: number;
  usdcUsd: number;
  sharePrice: number;
  totalSupply: number;
  stocks: StockState[];
};

type Ud = { result?: unknown; status: string }[] | undefined;
type Price = { price: bigint; conf: bigint; updatedAt: bigint; marketOpen: boolean };
type Status = readonly [number, bigint, bigint, bigint, bigint, boolean];

/** One multicall for the whole Stock Desk, refreshed every 10 s. */
export function useStockDesk() {
  const eq = { address: STOCK_ADDR.oracle, abi: equityOracleAbi } as const;
  const pool = { address: STOCK_ADDR.pool, abi: poolAbi } as const;
  const contracts = [
    { ...pool, functionName: "navUsd" },
    { ...pool, functionName: "totalAssets" },
    { ...pool, functionName: "totalSupply" },
    { ...pool, functionName: "valueUsd", args: [TOKENS.USDC.address] },
    { ...eq, functionName: "gapConfPerSqrtHourBps" },
    { ...eq, functionName: "maxGapConfBps" },
    ...STOCK_LIST.flatMap((s) => [
      { ...eq, functionName: "getPrice", args: [s.address] },
      { ...eq, functionName: "marketStatus", args: [s.address] },
      { ...pool, functionName: "valueUsd", args: [s.address] },
    ]),
  ];
  const q = useReadContracts({ contracts: contracts as never, query: { refetchInterval: 10_000 } });
  const d = q.data as Ud;

  let data: StockDesk | undefined;
  if (d && d.every((x) => x.status === "success")) {
    const r = (i: number) => d[i].result;
    const nav = Number(r(0) as bigint) / 1e18;
    const totalAssets = Number(r(1) as bigint) / 1e6;
    const totalSupply = Number(r(2) as bigint) / 1e12;
    const stocks: StockState[] = STOCK_LIST.map((s, i) => {
      const p = r(6 + i * 3) as Price;
      const st = r(7 + i * 3) as Status;
      const price = Number(p.price) / 1e18;
      return {
        key: s.key,
        price,
        confBps: price ? (Number(p.conf) / 1e18 / price) * 10_000 : 0,
        updatedAt: Number(p.updatedAt),
        marketOpen: p.marketOpen,
        gapBps: Number(st[3]),
        eventBps: Number(st[4]),
        frozen: st[5],
        valueUsd: Number(r(8 + i * 3) as bigint) / 1e18,
      };
    });
    const st0 = r(7) as Status;
    data = {
      session: Number(st0[0]) as SessionIdx,
      lastCloseAt: Number(st0[1]),
      nextOpenAt: Number(st0[2]),
      gapBps: Number(st0[3]),
      gapPerSqrtHourBps: Number(r(4)),
      maxGapBps: Number(r(5)),
      navUsd: nav,
      usdcUsd: Number(r(3) as bigint) / 1e18,
      sharePrice: totalSupply ? totalAssets / totalSupply : 1,
      totalSupply,
      stocks,
    };
  }
  return { data, isLoading: q.isLoading, refetch: q.refetch };
}

export type StockQuote = {
  amountOut: bigint;
  out: number;
  usdIn: number;
  feeUsd: number;
  spread: { base: number; closed: number; confidence: number; stale: number; skew: number; total: number };
};

/** Quote on the Stock Desk pool. `inDecimals` / `outDecimals` are the token decimals. */
export function useStockQuote(
  tokenIn: `0x${string}`,
  tokenOut: `0x${string}`,
  amountIn: bigint,
  outDecimals: number,
) {
  const enabled = amountIn > 0n && tokenIn !== tokenOut;
  const q = useReadContract({
    address: STOCK_ADDR.pool,
    abi: poolAbi,
    functionName: "quote",
    args: [tokenIn, tokenOut, amountIn],
    query: { enabled, refetchInterval: 10_000 },
  });
  let quote: StockQuote | undefined;
  if (q.data && enabled) {
    const v = q.data as { amountOut: bigint; usdIn: bigint; feeUsd: bigint; marketOpenIn: boolean; marketOpenOut: boolean; spread: Record<string, bigint> };
    quote = {
      amountOut: v.amountOut,
      out: Number(v.amountOut) / 10 ** outDecimals,
      usdIn: Number(v.usdIn) / 1e18,
      feeUsd: Number(v.feeUsd) / 1e18,
      spread: {
        base: Number(v.spread.base),
        closed: Number(v.spread.closed),
        confidence: Number(v.spread.confidence),
        stale: Number(v.spread.stale),
        skew: Number(v.spread.skew),
        total: Number(v.spread.total),
      },
    };
  }
  let error: string | undefined;
  let errorName: string | undefined;
  if (q.error) {
    const e = q.error as unknown;
    if (e instanceof BaseError) {
      const rv = e.walk((x) => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null;
      errorName = rv?.data?.errorName;
      error = errorName ? ERROR_COPY[errorName] ?? errorName : "Couldn't load a quote. Retrying…";
    } else error = "Quote unavailable";
  }
  const healing = useOracleHeal(enabled ? errorName : undefined, q.refetch);
  if (healing) error = undefined;
  const raw = q.data as { usdIn: bigint; marketOpenIn: boolean; marketOpenOut: boolean } | undefined;
  const cap = useTradeCap(STOCK_ADDR.risk, tokenIn, tokenOut, enabled ? raw?.marketOpenIn : undefined, enabled ? raw?.marketOpenOut : undefined);
  const tooLarge = !!quote && cap !== undefined && quote.usdIn > cap;
  if (tooLarge && !error) error = capMessage(cap!, !!(raw?.marketOpenIn && raw?.marketOpenOut));
  return { quote, error, tooLarge, healing, isLoading: (q.isLoading || healing) && enabled };
}
