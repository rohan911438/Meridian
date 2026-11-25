import { createPublicClient, http, type AbiEvent, type Address } from "viem";
import { baseSepolia } from "viem/chains";
import { DEPLOYMENT } from "./generated";

/**
 * Event logs need an RPC with a wide eth_getLogs range (sepolia.base.org caps it at 200 blocks).
 * Override with NEXT_PUBLIC_LOGS_RPC_URL, e.g. a CDP or Alchemy endpoint.
 */
export const LOGS_RPC_URL = process.env.NEXT_PUBLIC_LOGS_RPC_URL || "https://base-sepolia-rpc.publicnode.com";

export const logsClient = createPublicClient({ chain: baseSepolia, transport: http(LOGS_RPC_URL) });

/** All logs of `event` emitted by `address` since deployment. Falls back to chunked reads if the range is refused. */
export async function getAllLogs<E extends AbiEvent>(address: Address, event: E) {
  const fromBlock = BigInt(DEPLOYMENT.deployBlock);
  try {
    return await logsClient.getLogs({ address, event, fromBlock, toBlock: "latest" });
  } catch {
    const latest = await logsClient.getBlockNumber();
    const step = 5_000n;
    const ranges: [bigint, bigint][] = [];
    for (let b = fromBlock; b <= latest; b += step) ranges.push([b, b + step - 1n > latest ? latest : b + step - 1n]);
    const parts = await Promise.all(ranges.map(([f, t]) => logsClient.getLogs({ address, event, fromBlock: f, toBlock: t })));
    return parts.flat();
  }
}
