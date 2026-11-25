import { DEPLOYMENT } from "./generated";

export type TokenKey = "USDC" | "EUR" | "MXN" | "BRL";

export type TokenMeta = {
  key: TokenKey;
  address: `0x${string}`;
  symbol: string; // on-chain test symbol
  code: string; // ISO currency code
  name: string;
  glyph: string;
  region: string;
  decimals: number;
  color: string; // css rgb triple var name
  hex: string;
};

export const TOKENS: Record<TokenKey, TokenMeta> = {
  USDC: {
    key: "USDC",
    address: DEPLOYMENT.mUSDC as `0x${string}`,
    symbol: "mUSDC",
    code: "USD",
    name: "US Dollar",
    glyph: "$",
    region: "United States",
    decimals: 6,
    color: "blue",
    hex: "#60A5FA",
  },
  EUR: {
    key: "EUR",
    address: DEPLOYMENT.mEURC as `0x${string}`,
    symbol: "mEURC",
    code: "EUR",
    name: "Euro",
    glyph: "€",
    region: "Eurozone",
    decimals: 6,
    color: "violet",
    hex: "#A78BFA",
  },
  MXN: {
    key: "MXN",
    address: DEPLOYMENT.mMXN as `0x${string}`,
    symbol: "mMXN",
    code: "MXN",
    name: "Mexican Peso",
    glyph: "MX$",
    region: "Mexico",
    decimals: 6,
    color: "teal",
    hex: "#5EEAD4",
  },
  BRL: {
    key: "BRL",
    address: DEPLOYMENT.mBRL as `0x${string}`,
    symbol: "mBRL",
    code: "BRL",
    name: "Brazilian Real",
    glyph: "R$",
    region: "Brazil",
    decimals: 6,
    color: "warn",
    hex: "#FBBF24",
  },
};

export const TOKEN_LIST = Object.values(TOKENS);

export const tokenByAddress = (a?: string) =>
  TOKEN_LIST.find((t) => t.address.toLowerCase() === a?.toLowerCase());

export const MRD = {
  address: DEPLOYMENT.MRD as `0x${string}`,
  symbol: "MRD-test",
  decimals: 18,
};

export const ADDR = {
  pool: DEPLOYMENT.MeridianPool as `0x${string}`,
  oracle: DEPLOYMENT.ManualOracleAdapter as `0x${string}`,
  risk: DEPLOYMENT.RiskConfig as `0x${string}`,
  backstop: DEPLOYMENT.Backstop as `0x${string}`,
};

export const EXPLORER = "https://sepolia.basescan.org";
export const txUrl = (h: string) => `${EXPLORER}/tx/${h}`;
export const addrUrl = (a: string) => `${EXPLORER}/address/${a}`;
