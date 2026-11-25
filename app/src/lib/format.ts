export const fromUnits = (v: bigint | undefined, decimals: number) =>
  v === undefined ? 0 : Number(v) / 10 ** decimals;

export const fmtNum = (n: number, max = 2, min = 0) =>
  n.toLocaleString("en-US", { maximumFractionDigits: max, minimumFractionDigits: min });

export const fmtUsd = (n: number, max = 2) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: max });

export const fmtCompactUsd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });

export const shortAddr = (a?: string) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");

export const shortHash = (h?: string) => (h ? `${h.slice(0, 8)}…${h.slice(-6)}` : "");

/** Parse a decimal string to base units without floating point error. */
export function toUnits(value: string, decimals: number): bigint {
  const clean = value.replace(/,/g, "").trim();
  if (!clean || !/^\d*\.?\d*$/.test(clean)) return 0n;
  const [i = "0", f = ""] = clean.split(".");
  const frac = (f + "0".repeat(decimals)).slice(0, decimals);
  return BigInt(i || "0") * 10n ** BigInt(decimals) + BigInt(frac || "0");
}

export const wadToNum = (v: bigint | undefined) => (v === undefined ? 0 : Number(v) / 1e18);

export const ago = (unixSeconds: number) => {
  const s = Math.max(0, Math.floor(Date.now() / 1000 - unixSeconds));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};
