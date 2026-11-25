import { createPublicClient, http, parseAbiItem } from "viem";
import { baseSepolia } from "viem/chains";
import { DEPLOYMENT, poolAbi } from "../generated";
import { getAllLogs } from "../logs";
import { TOKEN_LIST, tokenByAddress, type TokenKey } from "../tokens";

export const rpc = createPublicClient({
  chain: baseSepolia,
  transport: http(process.env.NEXT_PUBLIC_RPC_URL || "https://sepolia.base.org", { retryCount: 3 }),
});

const SWAP = parseAbiItem(
  "event Swap(address indexed trader, address indexed recipient, address indexed tokenIn, address tokenOut, uint256 amountIn, uint256 amountOut, uint256 priceIn, uint256 priceOut, uint256 spreadBps, uint256 protocolFee)",
);
const DEPOSIT = parseAbiItem("event Deposit(address indexed sender, address indexed owner, uint256 assets, uint256 shares)");
const WITHDRAW = parseAbiItem(
  "event Withdraw(address indexed sender, address indexed receiver, address indexed owner, uint256 assets, uint256 shares)",
);
const pool = DEPLOYMENT.MeridianPool as `0x${string}`;

/** Aggregated protocol stats, computed from on-chain events (a minimal indexer). */
export async function computeStats() {
  const [swaps, deposits, withdrawals, nav, supply, assets] = await Promise.all([
    getAllLogs(pool, SWAP),
    getAllLogs(pool, DEPOSIT),
    getAllLogs(pool, WITHDRAW),
    rpc.readContract({ address: pool, abi: poolAbi, functionName: "navUsd" }),
    rpc.readContract({ address: pool, abi: poolAbi, functionName: "totalSupply" }),
    rpc.readContract({ address: pool, abi: poolAbi, functionName: "totalAssets" }),
  ]);

  let volumeUsd = 0,
    feesUsd = 0,
    spreadWeighted = 0;
  const byPair: Record<string, { swaps: number; volumeUsd: number; avgSpreadBps: number }> = {};
  const traders = new Set<string>();
  const recent = swaps
    .map((l) => {
      const a = l.args;
      const tin = tokenByAddress(a.tokenIn);
      const tout = tokenByAddress(a.tokenOut);
      const amountIn = Number(a.amountIn) / 10 ** (tin?.decimals ?? 6);
      const usd = amountIn * (Number(a.priceIn) / 1e18);
      const spread = Number(a.spreadBps);
      volumeUsd += usd;
      feesUsd += (usd * spread) / 10_000;
      spreadWeighted += usd * spread;
      traders.add(a.trader!.toLowerCase());
      const pair = `${tin?.code}/${tout?.code}`;
      const p = (byPair[pair] ||= { swaps: 0, volumeUsd: 0, avgSpreadBps: 0 });
      p.avgSpreadBps = (p.avgSpreadBps * p.volumeUsd + spread * usd) / (p.volumeUsd + usd || 1);
      p.swaps += 1;
      p.volumeUsd += usd;
      return {
        hash: l.transactionHash,
        block: Number(l.blockNumber),
        pair,
        amountIn,
        amountOut: Number(a.amountOut) / 10 ** (tout?.decimals ?? 6),
        usd,
        spreadBps: spread,
      };
    })
    .sort((x, y) => y.block - x.block)
    .slice(0, 20);

  const totalSupply = Number(supply) / 1e12;
  return {
    chainId: DEPLOYMENT.chainId,
    pool,
    updatedAt: new Date().toISOString(),
    navUsd: Number(nav) / 1e18,
    sharePrice: totalSupply ? Number(assets) / 1e6 / totalSupply : 1,
    swaps: swaps.length,
    traders: traders.size,
    volumeUsd,
    feesUsd,
    avgSpreadBps: volumeUsd ? spreadWeighted / volumeUsd : 0,
    deposits: deposits.length,
    depositedUsd: deposits.reduce((s, l) => s + Number(l.args.assets) / 1e6, 0),
    withdrawals: withdrawals.length,
    byPair,
    recent,
  };
}

export function resolveToken(v: string | null): TokenKey | null {
  if (!v) return null;
  const up = v.toUpperCase();
  const byCode = TOKEN_LIST.find((t) => t.key === up || t.code === up || t.symbol.toUpperCase() === up);
  if (byCode) return byCode.key;
  return tokenByAddress(v)?.key ?? null;
}

