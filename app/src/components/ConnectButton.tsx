"use client";

import { useEffect, useRef, useState } from "react";
import { useAccount, useBalance, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { baseSepolia } from "wagmi/chains";
import { shortAddr, fmtNum } from "@/lib/format";
import { addrUrl } from "@/lib/tokens";

export function ConnectButton({ compact = false }: { compact?: boolean }) {
  const { address, isConnected, chainId } = useAccount();
  const { connectors, connect, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const { data: eth } = useBalance({ address });
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  if (!mounted) return <div className="h-10 w-28 rounded-full bg-white/5" />;

  const smart = connectors.find((c) => c.id === "coinbaseWalletSDK");
  const injected = connectors.find((c) => c.id === "injected");

  if (!isConnected) {
    return (
      <div className="relative" ref={ref}>
        <button className="btn-primary" disabled={isPending} onClick={() => setOpen((o) => !o)}>
          {isPending ? "Connecting…" : compact ? "Sign in" : "Sign in"}
        </button>
        {open && (
          <div className="glass-strong absolute right-0 top-12 z-50 w-72 rounded-2xl p-2 shadow-2xl">
            {smart && (
              <button
                className="flex w-full items-start gap-3 rounded-xl p-3 text-left transition hover:bg-white/5"
                onClick={() => {
                  connect({ connector: smart, chainId: baseSepolia.id });
                  setOpen(false);
                }}
              >
                <span className="mt-0.5 grid h-8 w-8 place-items-center rounded-lg bg-blue/20 text-blue">⌘</span>
                <span>
                  <span className="block text-sm font-medium">Passkey (Smart Wallet)</span>
                  <span className="block text-xs text-white/50">No extension, no seed phrase. Gas sponsored.</span>
                </span>
              </button>
            )}
            {injected && (
              <button
                className="flex w-full items-start gap-3 rounded-xl p-3 text-left transition hover:bg-white/5"
                onClick={() => {
                  connect({ connector: injected, chainId: baseSepolia.id });
                  setOpen(false);
                }}
              >
                <span className="mt-0.5 grid h-8 w-8 place-items-center rounded-lg bg-white/10">◎</span>
                <span>
                  <span className="block text-sm font-medium">Browser wallet</span>
                  <span className="block text-xs text-white/50">MetaMask, Rabby, Coinbase extension</span>
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  if (chainId !== baseSepolia.id) {
    return (
      <button className="btn-ghost border-warn/40 text-warn" onClick={() => switchChain({ chainId: baseSepolia.id })}>
        Switch to Base Sepolia
      </button>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <button className="btn-ghost num" onClick={() => setOpen((o) => !o)}>
        <span className="h-2 w-2 rounded-full bg-good" />
        {shortAddr(address)}
      </button>
      {open && (
        <div className="glass-strong absolute right-0 top-12 z-50 w-64 rounded-2xl p-3 shadow-2xl">
          <div className="label mb-1">Signed in</div>
          <a className="num block text-sm hover:text-teal" href={addrUrl(address!)} target="_blank" rel="noreferrer">
            {shortAddr(address)} ↗
          </a>
          <div className="mt-3 text-xs text-white/50">
            Gas balance: <span className="num text-white/80">{fmtNum(Number(eth?.formatted ?? 0), 5)} ETH</span>
          </div>
          <button
            className="mt-3 w-full rounded-xl border border-white/10 py-2 text-sm text-white/70 transition hover:bg-white/5"
            onClick={() => {
              disconnect();
              setOpen(false);
            }}
          >
            Disconnect
          </button>
        </div>
      )}
    </div>
  );
}
