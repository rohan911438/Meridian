"use client";

import { useState } from "react";
import { useAccount } from "wagmi";
import { useQueryClient } from "@tanstack/react-query";
import { tokenAbi } from "@/lib/generated";
import { TOKENS, MRD } from "@/lib/tokens";
import { useExecute, type ExecState } from "@/lib/useExecute";
import { toUnits } from "@/lib/format";
import { TxToast } from "./TxToast";

const DRIP: { address: `0x${string}`; amount: string; decimals: number }[] = [
  { address: TOKENS.USDC.address, amount: "1000", decimals: 6 },
  { address: TOKENS.EUR.address, amount: "500", decimals: 6 },
  { address: TOKENS.MXN.address, amount: "10000", decimals: 6 },
  { address: TOKENS.BRL.address, amount: "2500", decimals: 6 },
  { address: MRD.address, amount: "100", decimals: 18 },
];

const LABEL = "Test funds";

/**
 * Gasless first: /api/faucet sends gas ETH + tokens from a server wallet, so a brand-new wallet with
 * 0 ETH works with no signature. Falls back to the on-chain faucet (needs gas) if the server faucet
 * isn't configured.
 */
export function FaucetButton({ mobile = false }: { mobile?: boolean }) {
  const { address, isConnected } = useAccount();
  const qc = useQueryClient();
  const onchain = useExecute();
  const [server, setServer] = useState<ExecState>({ status: "idle" });
  const [successText, setSuccessText] = useState("");

  const state = onchain.state.status !== "idle" ? onchain.state : server;
  const reset = () => {
    onchain.reset();
    setServer({ status: "idle" });
  };

  async function claim() {
    if (!address) return;
    setServer({ status: "pending", label: LABEL });
    try {
      const r = await fetch("/api/faucet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address }),
      });
      if (r.status === 503) {
        setServer({ status: "idle" });
        setSuccessText("Test funds arrived: 1,000 mUSDC, 500 mEURC, 10,000 mMXN, 2,500 mBRL, 100 MRD.");
        await onchain.execute(
          DRIP.map((d) => ({ address: d.address, abi: tokenAbi, functionName: "faucet", args: [toUnits(d.amount, d.decimals)] })),
          LABEL,
        );
        qc.invalidateQueries();
        return;
      }
      const j = (await r.json()) as { ok?: boolean; already?: boolean; hashes?: `0x${string}`[]; sent?: string[]; message?: string };
      if (!r.ok || !j.ok) {
        setServer({ status: "error", label: LABEL, message: j.message ?? "The faucet is busy. Try again in a minute." });
        return;
      }
      setSuccessText(j.already ? "Your wallet already has test funds. You're ready to go." : `Sent to your wallet: ${j.sent?.join(", ")}. No gas needed.`);
      setServer({ status: "success", label: LABEL, hashes: j.hashes ?? [] });
      qc.invalidateQueries();
    } catch {
      setServer({ status: "error", label: LABEL, message: "Couldn't reach the faucet. Check your connection and try again." });
    }
  }

  if (!isConnected) return null;
  const busy = state.status === "pending";
  return (
    <>
      <button
        className={mobile ? "btn-ghost w-full" : "btn-ghost hidden sm:inline-flex"}
        disabled={busy}
        onClick={claim}
        title="Get free test currencies and gas (testnet only)"
      >
        <span className="text-teal">✦</span> {busy ? "Sending…" : "Get test funds"}
      </button>
      <TxToast state={state} onClose={reset} successText={successText} pendingText={state === server ? "sending gas and tokens to your wallet…" : undefined} />
    </>
  );
}
