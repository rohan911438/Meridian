"use client";

import { useQuery } from "@tanstack/react-query";
import { parseAbiItem } from "viem";
import { ADDR, tokenByAddress } from "./tokens";
import { getAllLogs } from "./logs";

const SWAP = parseAbiItem(
  "event Swap(address indexed trader, address indexed recipient, address indexed tokenIn, address tokenOut, uint256 amountIn, uint256 amountOut, uint256 priceIn, uint256 priceOut, uint256 spreadBps, uint256 protocolFee)",
);

export type SwapEvent = {
  hash: `0x${string}`;
  block: bigint;
  trader: string;
  recipient: string;
  from: string;
  to: string;
  amountIn: number;
  amountOut: number;
  spreadBps: number;
  usd: number;
};

/** Reads every Swap event since deployment straight from the chain (a lightweight indexer). */
export function useSwapHistory() {
  return useQuery({
    queryKey: ["swaps", ADDR.pool],
    refetchInterval: 30_000,
    queryFn: async () => {
      const logs = await getAllLogs(ADDR.pool, SWAP);
      const out: SwapEvent[] = logs.map((l) => {
        const a = l.args;
        const tin = tokenByAddress(a.tokenIn);
        const tout = tokenByAddress(a.tokenOut);
        const amountIn = Number(a.amountIn) / 10 ** (tin?.decimals ?? 6);
        return {
          hash: l.transactionHash!,
          block: l.blockNumber!,
          trader: a.trader!,
          recipient: a.recipient!,
          from: tin?.code ?? "?",
          to: tout?.code ?? "?",
          amountIn,
          amountOut: Number(a.amountOut) / 10 ** (tout?.decimals ?? 6),
          spreadBps: Number(a.spreadBps),
          usd: amountIn * (Number(a.priceIn) / 1e18),
        };
      });
      return out.sort((x, y) => Number(y.block - x.block));
    },
  });
}
