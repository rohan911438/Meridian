"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAccount, useReadContracts } from "wagmi";
import { getAllLogs } from "@/lib/logs";
import { erc20Abi, parseAbiItem } from "viem";
import { backstopAbi } from "@/lib/generated";
import { ADDR, MRD, TOKEN_LIST, txUrl } from "@/lib/tokens";
import { useExecute } from "@/lib/useExecute";
import { useSwapHistory } from "@/lib/useSwapHistory";
import { fmtNum, fmtUsd, shortHash, toUnits } from "@/lib/format";
import { CurrencyBadge } from "@/components/ui/CurrencyBadge";
import { ConnectButton } from "@/components/ConnectButton";
import { TxToast } from "@/components/TxToast";
import { SplitText } from "@/components/fx/Kinetic";

const LOSS = parseAbiItem("event LossCovered(uint256 amount, address recipient, bytes32 incidentId)");

export function StakeClient() {
  const { address, isConnected } = useAccount();
  const [tab, setTab] = useState<"stake" | "unstake">("stake");
  const [amount, setAmount] = useState("100");
  const { execute, state, reset } = useExecute();
  const { data: swaps } = useSwapHistory();
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  const global = useReadContracts({
    contracts: [
      { address: ADDR.backstop, abi: backstopAbi, functionName: "totalStaked" },
      { address: ADDR.backstop, abi: backstopAbi, functionName: "totalShares" },
      { address: ADDR.backstop, abi: backstopAbi, functionName: "maxSlashBps" },
      { address: ADDR.backstop, abi: backstopAbi, functionName: "cooldown" },
    ],
    query: { refetchInterval: 15_000 },
  });
  const totalStaked = Number((global.data?.[0]?.result as bigint | undefined) ?? 0n) / 1e18;
  const totalShares = (global.data?.[1]?.result as bigint | undefined) ?? 0n;
  const maxSlashBps = Number(global.data?.[2]?.result ?? 0);
  const cooldown = Number(global.data?.[3]?.result ?? 0);

  const fx = TOKEN_LIST;
  const user = useReadContracts({
    contracts: (address
      ? [
          { address: ADDR.backstop, abi: backstopAbi, functionName: "stakedBalance", args: [address] },
          { address: ADDR.backstop, abi: backstopAbi, functionName: "sharesOf", args: [address] },
          { address: ADDR.backstop, abi: backstopAbi, functionName: "unstakeRequests", args: [address] },
          { address: MRD.address, abi: erc20Abi, functionName: "balanceOf", args: [address] },
          { address: MRD.address, abi: erc20Abi, functionName: "allowance", args: [address, ADDR.backstop] },
          ...fx.map((t) => ({ address: ADDR.backstop, abi: backstopAbi, functionName: "pendingRewards", args: [address, t.address] })),
        ]
      : []) as never,
    query: { enabled: !!address, refetchInterval: 15_000 },
  });
  const ud = user.data as { result?: unknown }[] | undefined;
  const staked = Number((ud?.[0]?.result as bigint | undefined) ?? 0n) / 1e18;
  const shares = (ud?.[1]?.result as bigint | undefined) ?? 0n;
  const req = ud?.[2]?.result as readonly [bigint, bigint] | undefined;
  const reqShares = req?.[0] ?? 0n;
  const unlockAt = Number(req?.[1] ?? 0n);
  const mrdBal = (ud?.[3]?.result as bigint | undefined) ?? 0n;
  const allowance = (ud?.[4]?.result as bigint | undefined) ?? 0n;
  const rewards = fx.map((t, i) => ({
    t,
    amount: Number((ud?.[5 + i]?.result as bigint | undefined) ?? 0n) / 10 ** t.decimals,
  }));
  const hasRewards = rewards.some((r) => r.amount > 0);

  // Fees routed to stakers, from swap history (protocol share of spread).
  const feesUsd = useMemo(() => (swaps ?? []).reduce((s, x) => s + (x.usd * x.spreadBps) / 10_000 * 0.15, 0), [swaps]);

  const losses = useQuery({
    queryKey: ["losses", ADDR.backstop],
    queryFn: () => getAllLogs(ADDR.backstop, LOSS),
  });

  const units = useMemo(() => toUnits(amount, 18), [amount]);
  const unstakeShares = totalShares && staked ? (units * shares) / BigInt(Math.max(1, Math.round(staked * 1e18))) : 0n;
  const cooling = reqShares > 0n;
  const ready = cooling && now >= unlockAt;

  async function submit() {
    if (tab === "stake") {
      const calls = [];
      if (allowance < units) calls.push({ address: MRD.address, abi: erc20Abi, functionName: "approve", args: [ADDR.backstop, units] });
      calls.push({ address: ADDR.backstop, abi: backstopAbi, functionName: "stake", args: [units] });
      await execute(calls as never, "Stake MRD");
    } else if (ready) {
      await execute([{ address: ADDR.backstop, abi: backstopAbi, functionName: "unstake" }] as never, "Unstake MRD");
    } else {
      const s = unstakeShares > shares ? shares : unstakeShares;
      await execute([{ address: ADDR.backstop, abi: backstopAbi, functionName: "requestUnstake", args: [s] }] as never, "Request unstake");
    }
    user.refetch();
    global.refetch();
  }

  return (
    <div className="mx-auto max-w-page px-4 py-12 sm:px-6 lg:py-20">
      <div className="grid gap-10 lg:grid-cols-[1fr_420px]">
        <div>
          <div className="label">Stake · $MRD backstop</div>
          <h1 className="mt-4 text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1] tracking-tightest">
            <SplitText text="Stand behind the desk." />
            <br />
            <SplitText text="Share in every spread." delay={0.25} wordClassName="font-serif font-normal italic text-shimmer pr-[0.06em]" />
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-white/55">
            Stakers are the first line of defense. If an oracle fails and the vault loses money, staked $MRD covers it,
            up to a hard cap per incident. In return, 15% of every spread flows to stakers, paid in the real currencies
            traded.
          </p>

          <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Total staked" value={`${fmtNum(totalStaked, 0)}`} hint="MRD-test" />
            <Stat label="Fees to stakers" value={fmtUsd(feesUsd, 2)} hint="Since launch, all currencies" />
            <Stat label="Max slash / incident" value={`${maxSlashBps / 100}%`} hint="Hard-capped in the contract" />
            <Stat label="Unstake cooldown" value={cooldown >= 86400 ? `${Math.round(cooldown / 86400)}d` : cooldown >= 3600 ? `${Math.round(cooldown / 3600)}h` : `${Math.round(cooldown / 60)} min`} hint="Still slashable while cooling" />
          </div>

          <div className="mt-6 glass rounded-3xl p-6">
            <div className="label">The deal, in plain words</div>
            <div className="mt-5 grid gap-6 text-sm md:grid-cols-3">
              <Deal n="01" t="You earn real fees" b="Rewards are paid in USDC, EURC, MXN and BRL from actual trades. No inflationary emissions." />
              <Deal n="02" t="You carry real risk" b={`If the vault takes a loss, up to ${maxSlashBps / 100 || 30}% of the staked pool can be used to cover it, pro-rata.`} />
              <Deal n="03" t="No running from a fire" b="Unstaking has a cooldown, and stake stays slashable during it. Stakers can't exit just before a loss lands." />
            </div>
          </div>

          <div className="mt-6 glass rounded-3xl p-6">
            <div className="flex items-baseline justify-between">
              <div className="label">Loss history</div>
              <span className="text-xs text-white/40">LossCovered events</span>
            </div>
            {losses.data && losses.data.length > 0 ? (
              <div className="mt-4 divide-y divide-white/[0.05]">
                {losses.data.map((l) => (
                  <a key={l.transactionHash} href={txUrl(l.transactionHash!)} target="_blank" rel="noreferrer" className="flex justify-between py-3 text-sm">
                    <span className="num">{fmtNum(Number(l.args.amount) / 1e18, 2)} MRD covered</span>
                    <span className="num text-white/45">{shortHash(l.transactionHash!)} ↗</span>
                  </a>
                ))}
              </div>
            ) : (
              <div className="mt-4 flex items-center gap-3 rounded-2xl bg-good/[0.06] px-4 py-4 text-sm text-white/70">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-good/15 text-good">✓</span>
                No losses covered yet. The backstop has never been touched.
              </div>
            )}
          </div>
        </div>

        <div className="lg:sticky lg:top-24 lg:self-start">
          <div className="glass-strong ring-gradient beam rounded-[2rem] p-2">
            <div className="flex gap-1 rounded-[1.6rem] bg-black/30 p-1">
              {(["stake", "unstake"] as const).map((t) => (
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
              {!(tab === "unstake" && cooling) && (
                <div className="rounded-2xl bg-black/30 p-5">
                  <div className="flex justify-between text-xs text-white/45">
                    <span>Amount (MRD-test)</span>
                    {isConnected && (
                      <button className="num hover:text-white" onClick={() => setAmount(String(tab === "stake" ? Number(mrdBal) / 1e18 : staked))}>
                        {tab === "stake" ? `Wallet ${fmtNum(Number(mrdBal) / 1e18, 2)}` : `Staked ${fmtNum(staked, 2)}`} · Max
                      </button>
                    )}
                  </div>
                  <input
                    value={amount}
                    inputMode="decimal"
                    onChange={(e) => /^\d*\.?\d*$/.test(e.target.value) && setAmount(e.target.value)}
                    className="num mt-2 w-full bg-transparent text-4xl font-semibold tracking-tight outline-none"
                    aria-label="Amount of MRD"
                  />
                </div>
              )}
              {tab === "unstake" && cooling && (
                <div className="rounded-2xl bg-black/30 p-5 text-center">
                  <div className="label">{ready ? "Ready to withdraw" : "Cooling down"}</div>
                  <div className="num mt-3 text-4xl font-semibold">{ready ? "00:00:00" : fmtCountdown(unlockAt - now)}</div>
                  <div className="mt-2 text-xs text-white/45">Still slashable until withdrawn</div>
                </div>
              )}

              <div className="mt-3 space-y-2 rounded-2xl border border-white/[0.06] p-4 text-sm">
                <Line k="Your stake" v={`${fmtNum(staked, 2)} MRD`} />
                <Line k="Your share of the backstop" v={`${totalStaked ? fmtNum((staked / totalStaked) * 100, 2) : 0}%`} />
              </div>

              <div className="mt-4">
                {!isConnected ? (
                  <div className="flex justify-center">
                    <ConnectButton />
                  </div>
                ) : (
                  <button
                    className="btn-primary w-full !py-4 text-base"
                    disabled={state.status === "pending" || (tab === "stake" && (units === 0n || units > mrdBal)) || (tab === "unstake" && cooling && !ready) || (tab === "unstake" && !cooling && shares === 0n)}
                    onClick={submit}
                  >
                    {state.status === "pending"
                      ? "Confirm in your wallet…"
                      : tab === "stake"
                        ? units > mrdBal
                          ? "Not enough MRD. Get test funds above"
                          : "Stake & back the desk"
                        : cooling
                          ? ready
                            ? "Withdraw MRD"
                            : "Cooling down…"
                          : "Start cooldown"}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="glass mt-4 rounded-[2rem] p-5">
            <div className="flex items-center justify-between">
              <div className="label">Claimable rewards</div>
              <button
                className="btn-ghost !px-3 !py-1.5 text-xs"
                disabled={!hasRewards || state.status === "pending"}
                onClick={async () => {
                  await execute([{ address: ADDR.backstop, abi: backstopAbi, functionName: "claim" }] as never, "Claim rewards");
                  user.refetch();
                }}
              >
                Claim all
              </button>
            </div>
            <div className="mt-4 space-y-2.5">
              {rewards.map(({ t, amount: a }) => (
                <div key={t.key} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2">
                    <CurrencyBadge k={t.key} size={20} /> {t.code}
                  </span>
                  <span className={`num ${a > 0 ? "text-teal" : "text-white/35"}`}>{fmtNum(a, 4)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <TxToast state={state} onClose={reset} />
    </div>
  );
}

function fmtCountdown(s: number) {
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    x = s % 60;
  return [h, m, x].map((v) => String(Math.max(0, v)).padStart(2, "0")).join(":");
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="glass rounded-2xl p-4">
      <div className="label">{label}</div>
      <div className="num mt-2 text-2xl font-semibold tracking-tight">{value}</div>
      <div className="mt-1 text-[11px] text-white/35">{hint}</div>
    </div>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-white/45">{k}</span>
      <span className="num text-white/80">{v}</span>
    </div>
  );
}

function Deal({ n, t, b }: { n: string; t: string; b: string }) {
  return (
    <div>
      <div className="num font-mono text-xs text-teal">{n}</div>
      <div className="mt-2 font-medium">{t}</div>
      <p className="mt-1 text-white/50">{b}</p>
    </div>
  );
}

