import { STOCK_DEPLOYMENT } from "./generated";

export type StockKey = "AAPL" | "NVDA" | "TSLA" | "GOOGL" | "MSFT" | "AMZN";

export type StockMeta = {
  key: StockKey;
  address: `0x${string}`;
  symbol: string; // testnet mirror symbol
  name: string;
  mirrors: string; // Coinbase tokenized stock it mirrors on Base mainnet
  decimals: number;
  hex: string;
};

const s = (key: StockKey, name: string, hex: string): StockMeta => ({
  key,
  address: STOCK_DEPLOYMENT[`m${key}`] as `0x${string}`,
  symbol: `m${key}`,
  name,
  mirrors: `${key}c`,
  decimals: 8,
  hex,
});

export const STOCKS: Record<StockKey, StockMeta> = {
  AAPL: s("AAPL", "Apple", "#E5E7EB"),
  NVDA: s("NVDA", "NVIDIA", "#86EFAC"),
  TSLA: s("TSLA", "Tesla", "#FCA5A5"),
  GOOGL: s("GOOGL", "Alphabet", "#93C5FD"),
  MSFT: s("MSFT", "Microsoft", "#67E8F9"),
  AMZN: s("AMZN", "Amazon", "#FDBA74"),
};

export const STOCK_LIST = Object.values(STOCKS);

export const STOCK_ADDR = {
  pool: STOCK_DEPLOYMENT.StockPool as `0x${string}`,
  oracle: STOCK_DEPLOYMENT.EquitySessionOracle as `0x${string}`,
  risk: STOCK_DEPLOYMENT.StockRiskConfig as `0x${string}`,
};

export const SESSION = ["Closed", "Pre-market", "Regular session", "After-hours", "Overnight"] as const;
export type SessionIdx = 0 | 1 | 2 | 3 | 4;

/** Why the market is closed, from New York local time (holidays come from the on-chain calendar). */
export function closedReason(nowSec: number): string {
  const ny = new Date(new Date(nowSec * 1000).toLocaleString("en-US", { timeZone: "America/New_York" }));
  const wd = ny.getDay();
  if (wd === 0 || wd === 6) return "Weekend";
  if (wd === 5 && ny.getHours() >= 20) return "Weekend";
  return "Market holiday";
}

export const countdown = (sec: number) => {
  if (sec <= 0) return "now";
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return `${m}m`;
};
