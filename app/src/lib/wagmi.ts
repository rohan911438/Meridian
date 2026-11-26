import { http, createConfig, cookieStorage, createStorage } from "wagmi";
import { baseSepolia } from "wagmi/chains";
import { coinbaseWallet, injected } from "wagmi/connectors";

export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || "https://sepolia.base.org";
// Gas sponsorship goes through our own /api/paymaster proxy so the CDP key stays server-side.
// NEXT_PUBLIC_PAYMASTER_URL can still point straight at a paymaster (e.g. for local testing).
export const PAYMASTER_URL =
  process.env.NEXT_PUBLIC_PAYMASTER_URL ||
  (process.env.NEXT_PUBLIC_SPONSOR_GAS === "1" && typeof window !== "undefined" ? `${window.location.origin}/api/paymaster` : "");

export const wagmiConfig = createConfig({
  chains: [baseSepolia],
  connectors: [
    // Coinbase Smart Wallet: passkey sign-in, no extension, no seed phrase.
    coinbaseWallet({ appName: "Meridian", preference: "smartWalletOnly" }),
    injected({ shimDisconnect: true }),
  ],
  transports: { [baseSepolia.id]: http(RPC_URL) },
  ssr: true,
  storage: createStorage({ storage: cookieStorage }),
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
