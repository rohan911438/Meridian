"use client";

import { useAccount } from "wagmi";
import { tokenAbi } from "@/lib/generated";
import { TOKENS, MRD } from "@/lib/tokens";
import { useExecute } from "@/lib/useExecute";
import { toUnits } from "@/lib/format";
import { TxToast } from "./TxToast";

const DRIP: { address: `0x${string}`; amount: string; decimals: number }[] = [
  { address: TOKENS.USDC.address, amount: "1000", decimals: 6 },
  { address: TOKENS.EUR.address, amount: "500", decimals: 6 },
  { address: TOKENS.MXN.address, amount: "10000", decimals: 6 },
  { address: TOKENS.BRL.address, amount: "2500", decimals: 6 },
  { address: MRD.address, amount: "100", decimals: 18 },
];

export function FaucetButton({ mobile = false }: { mobile?: boolean }) {
  const { isConnected } = useAccount();
  const { execute, state, reset } = useExecute();
  if (!isConnected) return null;
  return (
    <>
      <button
        className={mobile ? "btn-ghost w-full" : "btn-ghost hidden sm:inline-flex"}
        disabled={state.status === "pending"}
        onClick={() =>
          execute(
            DRIP.map((d) => ({
              address: d.address,
              abi: tokenAbi,
              functionName: "faucet",
              args: [toUnits(d.amount, d.decimals)],
            })),
            "Test funds",
          )
        }
        title="Mint test currencies (testnet only)"
      >
        <span className="text-teal">✦</span> {state.status === "pending" ? "Minting…" : "Get test funds"}
      </button>
      <TxToast state={state} onClose={reset} successText="Test funds arrived: 1,000 mUSDC, 500 mEURC, 10,000 mMXN, 2,500 mBRL, 100 MRD." />
    </>
  );
}
