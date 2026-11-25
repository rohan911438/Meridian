"use client";

import { useReadContracts } from "wagmi";
import { erc20Abi } from "viem";
import { oracleAbi, poolAbi, riskAbi } from "./generated";
import { ADDR, TOKEN_LIST, type TokenKey } from "./tokens";

export type AssetState = {
  key: TokenKey;
  price: number; // USD
  conf: number; // USD
  confBps: number;
  updatedAt: number;
  marketOpen: boolean;
  balance: number; // pool balance (whole tokens)
  valueUsd: number;
  weightBps: number; // current share of NAV
  targetWeightBps: number;
  baseSpreadBps: number;
  closedPremiumBps: number;
  maxAgeOpen: number;
  maxAgeClosed: number;
  staleKneeAge: number;
  maxConfBps: number;
  maxSkewPremiumBps: number;
  maxTradeUsdOpen: number;
  maxTradeUsdClosed: number;
};

export type PoolState = {
  navUsd: number;
  totalAssets: number; // USDC
  totalSupply: number; // shares
  sharePrice: number; // USDC per share
  instantLiquidity: number;
  maxSpreadBps: number;
  protocolShareBps: number;
  usdcFloorBps: number;
  withdrawCooldown: number;
  paused: boolean;
  assets: AssetState[];
};

/** Reads the full pool state in one multicall, refreshed every 12s. */
export function usePool() {
  const perToken = TOKEN_LIST.flatMap((t) => [
    { address: ADDR.oracle, abi: oracleAbi, functionName: "getPrice", args: [t.address] } as const,
    { address: t.address, abi: erc20Abi, functionName: "balanceOf", args: [ADDR.pool] } as const,
    { address: ADDR.pool, abi: poolAbi, functionName: "valueUsd", args: [t.address] } as const,
    { address: ADDR.risk, abi: riskAbi, functionName: "assetConfig", args: [t.address] } as const,
  ]);
  const globals = [
    { address: ADDR.pool, abi: poolAbi, functionName: "navUsd" } as const,
    { address: ADDR.pool, abi: poolAbi, functionName: "totalAssets" } as const,
    { address: ADDR.pool, abi: poolAbi, functionName: "totalSupply" } as const,
    { address: ADDR.pool, abi: poolAbi, functionName: "instantLiquidity" } as const,
    { address: ADDR.risk, abi: riskAbi, functionName: "globalConfig" } as const,
  ];

  const q = useReadContracts({ contracts: [...perToken, ...globals], allowFailure: true });

  let data: PoolState | undefined;
  if (q.data) {
    const r = q.data;
    const g = perToken.length;
    const navUsd = Number((r[g].result as bigint | undefined) ?? 0n) / 1e18;
    const totalAssets = Number((r[g + 1].result as bigint | undefined) ?? 0n) / 1e6;
    const totalSupply = Number((r[g + 2].result as bigint | undefined) ?? 0n) / 1e12;
    const instant = Number((r[g + 3].result as bigint | undefined) ?? 0n) / 1e6;
    const gc = r[g + 4].result as
      | { maxSpreadBps: number; protocolShareBps: number; usdcFloorBps: number; withdrawCooldown: number; paused: boolean }
      | undefined;

    const assets: AssetState[] = TOKEN_LIST.map((t, i) => {
      const p = r[i * 4].result as { price: bigint; conf: bigint; updatedAt: bigint; marketOpen: boolean } | undefined;
      const bal = (r[i * 4 + 1].result as bigint | undefined) ?? 0n;
      const val = (r[i * 4 + 2].result as bigint | undefined) ?? 0n;
      const c = r[i * 4 + 3].result as Record<string, number | bigint | boolean> | undefined;
      const price = p ? Number(p.price) / 1e18 : 0;
      const conf = p ? Number(p.conf) / 1e18 : 0;
      const valueUsd = Number(val) / 1e18;
      return {
        key: t.key,
        price,
        conf,
        confBps: price ? Math.ceil((conf / price) * 10_000) : 0,
        updatedAt: p ? Number(p.updatedAt) : 0,
        marketOpen: p?.marketOpen ?? true,
        balance: Number(bal) / 10 ** t.decimals,
        valueUsd,
        weightBps: navUsd ? Math.round((valueUsd / navUsd) * 10_000) : 0,
        targetWeightBps: Number(c?.targetWeightBps ?? 0),
        baseSpreadBps: Number(c?.baseSpreadBps ?? 0),
        closedPremiumBps: Number(c?.closedPremiumBps ?? 0),
        maxAgeOpen: Number(c?.maxAgeOpen ?? 0),
        maxAgeClosed: Number(c?.maxAgeClosed ?? 0),
        staleKneeAge: Number(c?.staleKneeAge ?? 0),
        maxConfBps: Number(c?.maxConfBps ?? 0),
        maxSkewPremiumBps: Number(c?.maxSkewPremiumBps ?? 0),
        maxTradeUsdOpen: Number((c?.maxTradeUsdOpen as bigint | undefined) ?? 0n) / 1e18,
        maxTradeUsdClosed: Number((c?.maxTradeUsdClosed as bigint | undefined) ?? 0n) / 1e18,
      };
    });

    data = {
      navUsd,
      totalAssets,
      totalSupply,
      sharePrice: totalSupply ? totalAssets / totalSupply : 1,
      instantLiquidity: instant,
      maxSpreadBps: Number(gc?.maxSpreadBps ?? 0),
      protocolShareBps: Number(gc?.protocolShareBps ?? 0),
      usdcFloorBps: Number(gc?.usdcFloorBps ?? 0),
      withdrawCooldown: Number(gc?.withdrawCooldown ?? 0),
      paused: gc?.paused ?? false,
      assets,
    };
  }

  return { ...q, data };
}

/** Status of an asset's oracle, from the user's point of view. */
export function oracleHealth(a: AssetState, now = Date.now() / 1000) {
  const age = now - a.updatedAt;
  const maxAge = a.marketOpen ? a.maxAgeOpen : a.maxAgeClosed;
  if (a.key === "USDC") return { tone: "good" as const, label: "Pegged", age: 0 };
  if (age > maxAge) return { tone: "bad" as const, label: "Stale · trading halted", age };
  if (!a.marketOpen) return { tone: "warn" as const, label: "Market closed · wider spread", age };
  if (age > a.staleKneeAge) return { tone: "warn" as const, label: "Aging · small premium", age };
  return { tone: "good" as const, label: "Fresh", age };
}
