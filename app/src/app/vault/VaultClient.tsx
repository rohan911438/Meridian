"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useAccount, useReadContract, useReadContracts } from "wagmi";
import { erc20Abi } from "viem";
import { poolAbi } from "@/lib/generated";
import { ADDR, TOKENS } from "@/lib/tokens";
import { usePool, oracleHealth } from "@/lib/usePool";
import { useStats } from "@/lib/useStats";
import { useExecute } from "@/lib/useExecute";
import { fmtNum, fmtUsd, toUnits, ago } from "@/lib/format";
import { InventoryDonut } from "@/components/vault/InventoryDonut";
import { CurrencyBadge } from "@/components/ui/CurrencyBadge";
import { ConnectButton } from "@/components/ConnectButton";
import { TxToast } from "@/components/TxToast";
import { SplitText } from "@/components/fx/Kinetic";

export function VaultClient() {
  const { address, isConnected } = useAccount();
  const { data: pool, refetch } = usePool();
  const [tab, setTab] = useState<"deposit" | "withdraw">("deposit");
  const [amount, setAmount] = useState("1000");
  const { execute, state, reset } = useExecute();
  const { data: stats } = useStats();

  const user = useReadContracts({
    contracts: address
      ? [
          { address: ADDR.pool, abi: poolAbi, functionName: "balanceOf", args: [address] },
          { address: ADDR.pool, abi: poolAbi, functionName: "maxWithdraw", args: [address] },
          { address: TOKENS.USDC.address, abi: erc20Abi, functionName: "balanceOf", args: [address] },
          { address: TOKENS.USDC.address, abi: erc20Abi, functionName: "allowance", args: [address, ADDR.pool] },
        ]
      : [],
    query: { enabled: !!address },
  });
  const shares = (user.data?.[0]?.result as bigint | undefined) ?? 0n;
  const maxWithdraw = (user.data?.[1]?.result as bigint | undefined) ?? 0n;
  const usdcBal = (user.data?.[2]?.result as bigint | undefined) ?? 0n;
  const allowance = (user.data?.[3]?.result as bigint | undefined) ?? 0n;

  const units = useMemo(() => toUnits(amount, 6), [amount]);
  const positionUsd = pool ? (Number(shares) / 1e12) * pool.sharePrice : 0;
  const myShare = pool && pool.totalSupply ? Number(shares) / 1e12 / pool.totalSupply : 0;

  const overMax = tab === "withdraw" && units > maxWithdraw;
  const { data: queueShares } = useReadContract({
    address: ADDR.pool,
    abi: poolAbi,
    functionName: "previewWithdraw",
    args: [units],
    query: { enabled: overMax && units > 0n },
  });
  const overBal = tab === "deposit" && units > usdcBal;

  async function submit() {
    if (!address) return;
    if (tab === "deposit") {
      const calls = [];
      if (allowance < units) calls.push({ address: TOKENS.USDC.address, abi: erc20Abi, functionName: "approve", args: [ADDR.pool, units] });
      calls.push({ address: ADDR.pool, abi: poolAbi, functionName: "deposit", args: [units, address] });
      await execute(calls as never, "Deposit");
    } else if (overMax) {
      const sh = (queueShares as bigint | undefined) ?? 0n;
      const capped = sh > shares ? shares : sh;
      await execute([{ address: ADDR.pool, abi: poolAbi, functionName: "requestRedeem", args: [capped] }] as never, "Queue withdrawal");
    } else {
      await execute([{ address: ADDR.pool, abi: poolAbi, functionName: "withdraw", args: [units, address, address] }] as never, "Withdraw");
    }
    user.refetch();
    refetch();
  }

  return (
    <div className="mx-auto max-w-page px-4 py-12 sm:px-6 lg:py-20">
      <div className="grid gap-10 lg:grid-cols-[1fr_420px]">
        <div>
          <div className="label">Earn · Meridian vault</div>
          <h1 className="mt-4 text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1] tracking-tightest">
            <SplitText text="Be the bank." />
            <br />
            <SplitText text="Keep the spread." delay={0.25} wordClassName="font-serif font-normal italic text-shimmer pr-[0.06em]" />
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-white/55">
            Deposit USDC and you own a slice of a multi-currency FX desk. Every swap pays a spread into the vault, which
            raises the value of your share. Yield comes from real trades, not token emissions.
          </p>

          <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Vault NAV" value={pool ? fmtUsd(pool.navUsd, 0) : "—"} hint="All currencies at oracle mid" />
            <Stat label="Share price" value={pool ? fmtNum(pool.sharePrice, 4) : "—"} hint="USDC per mvUSDC share" />
            <Stat label="Instant liquidity" value={pool ? fmtUsd(pool.instantLiquidity, 0) : "—"} hint={`Keeps ≥${(pool?.usdcFloorBps ?? 0) / 100}% in USDC`} />
            <Stat label="Fees earned" value={stats ? fmtUsd(stats.feesUsd * (1 - (pool?.protocolShareBps ?? 1500) / 10_000), 2) : "—"} hint={stats ? `From ${fmtUsd(stats.volumeUsd, 0)} volume · ${100 - (pool?.protocolShareBps ?? 1500) / 100}% to LPs` : "Indexed onchain"} />
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="glass rounded-3xl p-6">
              <div className="label mb-5">Where your dollars sit</div>
              {pool ? <InventoryDonut assets={pool.assets} /> : <div className="h-56 animate-pulse rounded-2xl bg-white/5" />}
            </div>
            <div className="glass rounded-3xl p-6">
              <div className="label mb-5">Risk panel</div>
              <div className="space-y-3">
                {pool?.assets.map((a) => {
                  const h = oracleHealth(a);
                  return (
                    <div key={a.key} className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex items-center gap-2.5">
                        <CurrencyBadge k={a.key} size={22} />
                        <span>{TOKENS[a.key].code}</span>
                      </span>
                      <span className="flex items-center gap-2 text-xs text-white/55">
                        {a.key !== "USDC" && <span className="num text-white/35">{ago(a.updatedAt)}</span>}
                        <span className={`h-2 w-2 rounded-full ${h.tone === "good" ? "bg-good" : h.tone === "warn" ? "bg-warn" : "bg-bad"}`} />
                        {h.label}
                      </span>
                    </div>
                  );
                })}
                <div className="mt-4 space-y-2 border-t border-white/[0.06] pt-4 text-xs text-white/50">
                  <Line k="Guardian status" v={pool?.paused ? "Paused (withdrawals still open)" : "Active"} warn={pool?.paused} />
                  <Line k="Max spread (hard cap)" v={pool ? `${pool.maxSpreadBps} bps` : "—"} />
                  <Line k="Withdrawal cooldown (queue)" v={pool ? `${Math.round(pool.withdrawCooldown / 60)} min` : "—"} />
                  <Line k="First-loss cover" v="$MRD backstop, up to 30% per incident" />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 glass rounded-3xl p-6">
            <div className="label">Where the yield comes from</div>
            <div className="mt-5 grid gap-6 text-sm md:grid-cols-3">
              <Explain n="1" t="Traders pay a spread" b="Every swap pays a few basis points above the oracle mid. On closed markets, a bit more." />
              <Explain n="2" t={`${pool ? 100 - pool.protocolShareBps / 100 : 85}% stays in the vault`} b="The spread stays in the vault as inventory, so the value of every share goes up." />
              <Explain n="3" t="You withdraw more than you put in" b="Your shares are worth more USDC later. If losses happen, $MRD stakers absorb them first." />
            </div>
          </div>
        </div>

        <div className="lg:sticky lg:top-24 lg:self-start">
          <div className="glass-strong ring-gradient beam rounded-[2rem] p-2">
            <div className="flex gap-1 rounded-[1.6rem] bg-black/30 p-1">
              {(["deposit", "withdraw"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`flex-1 rounded-[1.3rem] py-2.5 text-sm font-medium capitalize transition ${tab === t ? "bg-white/10" : "text-white/50 hover:text-white/80"}`}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="p-4">
              <div className="rounded-2xl bg-black/30 p-5">
                <div className="flex justify-between text-xs text-white/45">
                  <span>Amount (USDC)</span>
                  {isConnected && (
                    <button
                      className="num hover:text-white"
                      onClick={() => setAmount(String(Number(tab === "deposit" ? usdcBal : maxWithdraw) / 1e6))}
                    >
                      {tab === "deposit" ? `Wallet ${fmtNum(Number(usdcBal) / 1e6, 2)}` : `Instant max ${fmtNum(Number(maxWithdraw) / 1e6, 2)}`} · Max
                    </button>
                  )}
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <input
                    value={amount}
                    inputMode="decimal"
                    onChange={(e) => /^\d*\.?\d*$/.test(e.target.value) && setAmount(e.target.value)}
                    className="num w-full bg-transparent text-4xl font-semibold tracking-tight outline-none"
                    aria-label="Amount in USDC"
                  />
                  <CurrencyBadge k="USDC" size={30} />
                </div>
              </div>

              <div className="mt-3 space-y-2 rounded-2xl border border-white/[0.06] p-4 text-sm">
                <Line k="Your position" v={fmtUsd(positionUsd, 2)} />
                <Line k="Your share of the desk" v={`${fmtNum(myShare * 100, 3)}%`} />
                {tab === "deposit" && pool && (
                  <Line k="You'll receive" v={`${fmtNum(Number(units) / 1e6 / pool.sharePrice, 4)} mvUSDC`} />
                )}
                {overMax && (
                  <div className="rounded-xl bg-blue/10 px-3 py-2 text-xs text-blue">
                    That&apos;s above instant liquidity. It will join the withdrawal queue and be claimable after the
                    cooldown, at the share price at that time.
                  </div>
                )}
              </div>

              <div className="mt-4">
                {!isConnected ? (
                  <div className="flex justify-center">
                    <ConnectButton />
                  </div>
                ) : (
                  <button className="btn-primary w-full !py-4 text-base" disabled={units === 0n || overBal || state.status === "pending"} onClick={submit}>
                    {state.status === "pending"
                      ? "Confirm in your wallet…"
                      : overBal
                        ? "Not enough mUSDC. Get test funds above"
                        : tab === "deposit"
                          ? "Deposit & start earning"
                          : overMax
                            ? "Join withdrawal queue"
                            : "Withdraw"}
                  </button>
                )}
              </div>
            </div>
          </div>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-4 px-4 text-xs leading-relaxed text-white/35">
            Testnet vault. Market making carries risk: if oracle prices move against inventory, share value can fall. The
            $MRD backstop covers losses first, up to its cap.
          </motion.p>
        </div>
      </div>
      <TxToast state={state} onClose={reset} successText="Vault updated." />
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="glass rounded-2xl p-4" title={hint}>
      <div className="label">{label}</div>
      <div className="num mt-2 text-2xl font-semibold tracking-tight">{value}</div>
      <div className="mt-1 text-[11px] text-white/35">{hint}</div>
    </div>
  );
}

function Line({ k, v, warn }: { k: string; v: string; warn?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-white/45">{k}</span>
      <span className={`num text-right ${warn ? "text-warn" : "text-white/80"}`}>{v}</span>
    </div>
  );
}

function Explain({ n, t, b }: { n: string; t: string; b: string }) {
  return (
    <div>
      <div className="num font-mono text-xs text-teal">0{n}</div>
      <div className="mt-2 font-medium">{t}</div>
      <p className="mt-1 text-white/50">{b}</p>
    </div>
  );
}
