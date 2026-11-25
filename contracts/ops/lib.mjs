// Shared helpers for Meridian ops scripts (demo runner, docs generator, keeper).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, http, defineChain } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, "..");
export const REPO = path.resolve(ROOT, "..");
export const CHAIN_ID = 84532;
export const EXPLORER = "https://sepolia.basescan.org";

export function loadEnv(file = path.join(ROOT, ".env")) {
  const env = {};
  if (!fs.existsSync(file)) return env;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const i = line.indexOf("=");
    env[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { ...env, ...process.env };
}

export function loadDeployment() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, "deployments", `${CHAIN_ID}.json`), "utf8"));
}

export function abi(contract, file = `${contract}.sol`) {
  const p = path.join(ROOT, "out", file, `${contract}.json`);
  return JSON.parse(fs.readFileSync(p, "utf8")).abi;
}

export const ABIS = {
  pool: () => abi("MeridianPool"),
  oracle: () => abi("ManualOracleAdapter"),
  risk: () => abi("RiskConfig"),
  backstop: () => abi("Backstop"),
  token: () => abi("TestStable"),
};

export function clients(privateKey, rpcUrl) {
  const chain = baseSepolia;
  const transport = http(rpcUrl || "https://sepolia.base.org", { retryCount: 5, retryDelay: 1500 });
  const publicClient = createPublicClient({ chain, transport });
  if (!privateKey) return { publicClient };
  const account = privateKeyToAccount(privateKey);
  const walletClient = createWalletClient({ chain, transport, account });
  return { publicClient, walletClient, account };
}

/** Live FX reference rates (USD per 1 unit of currency). ECB via Frankfurter, fallback open.er-api. */
export async function fetchFxUsd() {
  const tryJson = async (url) => {
    const r = await fetch(url, { redirect: "follow" });
    if (!r.ok) throw new Error(`${url} -> ${r.status}`);
    return r.json();
  };
  try {
    const j = await tryJson("https://api.frankfurter.app/latest?from=USD&to=EUR,MXN,BRL");
    return { source: `ECB via Frankfurter (${j.date})`, EUR: 1 / j.rates.EUR, MXN: 1 / j.rates.MXN, BRL: 1 / j.rates.BRL };
  } catch {
    const j = await tryJson("https://open.er-api.com/v6/latest/USD");
    return { source: `open.er-api (${j.time_last_update_utc})`, EUR: 1 / j.rates.EUR, MXN: 1 / j.rates.MXN, BRL: 1 / j.rates.BRL };
  }
}

/** Convert a float USD price to a 1e18 bigint, with 1 bp confidence. */
export function toWad(x) {
  const wad = BigInt(Math.round(x * 1e12)) * 1_000_000n;
  return { price: wad, conf: wad / 10_000n };
}

export const fmt = (v, d = 6, p = 4) => (Number(v) / 10 ** d).toLocaleString("en-US", { maximumFractionDigits: p });
