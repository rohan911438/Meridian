"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useAccount, useReadContracts } from "wagmi";
import { erc20Abi, isAddress } from "viem";
import { poolAbi } from "@/lib/generated";
import { ADDR, TOKENS, TOKEN_LIST, type TokenKey, txUrl } from "@/lib/tokens";
import { useQuote } from "@/lib/useQuote";
import { useExecute } from "@/lib/useExecute";
import { fmtNum, fmtUsd, toUnits, shortHash } from "@/lib/format";
import { CurrencyBadge } from "@/components/ui/CurrencyBadge";
import { SpreadTooltip } from "@/components/send/SpreadTooltip";
import { useShareCard } from "@/components/send/ShareCard";
import { ConnectButton } from "@/components/ConnectButton";
import { TxToast } from "@/components/TxToast";
import { SplitText } from "@/components/fx/Kinetic";

type Mode = "send" | "swap";
const SLIPPAGES = [10, 30, 100]; // bps
const BANK_RATE = 0.06;
const FINTECH_RATE = 0.015;

export function SendClient() {
  const { address, isConnected } = useAccount();
  const [mode, setMode] = useState<Mode>("send");
  const [from, setFrom] = useState<TokenKey>("USDC");
  const [to, setTo] = useState<TokenKey>("MXN");
  const [amount, setAmount] = useState("200");
  const [recipient, setRecipient] = useState("");
  const [slip, setSlip] = useState(30);
  const [done, setDone] = useState<{ hash: string; out: number; fee: number; amountIn: number } | null>(null);
  const share = useShareCard();
  const { execute, state, reset } = useExecute();

  const amountIn = useMemo(() => toUnits(amount, TOKENS[from].decimals), [amount, from]);
  const { quote, error, tooLarge, healing, isLoading } = useQuote(from, to, amountIn);

  const balances = useReadContracts({
    contracts: address
      ? [
          { address: TOKENS[from].address, abi: erc20Abi, functionName: "balanceOf", args: [address] },
          { address: TOKENS[from].address, abi: erc20Abi, functionName: "allowance", args: [address, ADDR.pool] },
          { address: TOKENS[to].address, abi: erc20Abi, functionName: "balanceOf", args: [address] },
        ]
      : [],
    query: { enabled: !!address },
  });
  const balIn = (balances.data?.[0]?.result as bigint | undefined) ?? 0n;
  const allowance = (balances.data?.[1]?.result as bigint | undefined) ?? 0n;
  const balOut = (balances.data?.[2]?.result as bigint | undefined) ?? 0n;

  useEffect(() => {
    if (from === to) setTo(from === "USDC" ? "MXN" : "USDC");
  }, [from, to]);

  const recipientAddr = mode === "send" && recipient ? recipient.trim() : address;
  const recipientValid = mode === "swap" || !recipient || isAddress(recipient.trim());
  const insufficient = isConnected && amountIn > balIn;
  const usd = quote?.usdIn ?? 0;

  async function submit() {
    if (!quote || !recipientAddr) return;
    const minOut = (quote.amountOut * BigInt(10_000 - slip)) / 10_000n;
    const calls = [];
    if (allowance < amountIn) {
      calls.push({ address: TOKENS[from].address, abi: erc20Abi, functionName: "approve", args: [ADDR.pool, amountIn] } as const);
    }
    calls.push({
      address: ADDR.pool,
      abi: poolAbi,
      functionName: "swap",
      args: [TOKENS[from].address, TOKENS[to].address, amountIn, minOut, recipientAddr as `0x${string}`],
    } as const);
    const hashes = await execute(calls as never, mode === "send" ? `Send to ${TOKENS[to].region}` : "Swap");
    if (hashes?.length) {
      setDone({ hash: hashes[hashes.length - 1], out: quote.out, fee: quote.feeUsd, amountIn: Number(amount) });
      balances.refetch();
    }
  }

  return (
    <div className="mx-auto grid max-w-page gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_440px] lg:py-20">
      <div className="lg:pt-6">
        <div className="label">Send & swap</div>
        <h1 className="mt-4 text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1] tracking-tightest">
          <SplitText text="Send money home" />
          <br />
          <SplitText text="like a text message." delay={0.25} wordClassName="font-serif font-normal italic text-shimmer pr-[0.06em]" />
        </h1>
        <p className="mt-6 max-w-md text-lg leading-relaxed text-white/55">
          Real exchange rates from oracles, an honest spread you can inspect, and settlement in about a second. No bank
          hours. No hidden markup.
        </p>

        <div className="mt-10 grid max-w-md gap-3">
          <SavingsRow label="Traditional bank" value={quote ? usd * BANK_RATE : undefined} muted />
          <SavingsRow label="Remittance fintech" value={quote ? usd * FINTECH_RATE : undefined} muted />
          <SavingsRow label="Meridian, live" value={quote?.feeUsd} />
          {quote && usd > 0 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-2 text-sm text-white/55">
              You keep <span className="num font-semibold text-teal">{fmtUsd(usd * BANK_RATE - quote.feeUsd)}</span> more
              than with a typical bank.
            </motion.div>
          )}
          <p className="text-[11px] text-white/30">Bank and fintech figures are typical-range estimates for comparison.</p>
        </div>
      </div>

      <div className="glass-strong ring-gradient beam relative rounded-[2rem] p-2 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)]">
        <div className="flex gap-1 rounded-[1.6rem] bg-black/30 p-1">
          {(["send", "swap"] as Mode[]).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`flex-1 rounded-[1.3rem] py-2.5 text-sm font-medium capitalize transition ${
                mode === m ? "bg-white/10 text-white" : "text-white/50 hover:text-white/80"
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="p-4">
          {/* You pay */}
          <div className="rounded-2xl bg-black/30 p-4">
            <div className="flex items-center justify-between text-xs text-white/45">
              <span>You {mode === "send" ? "send" : "pay"}</span>
              {isConnected && (
                <button className="num hover:text-white" onClick={() => setAmount(String(Number(balIn) / 10 ** TOKENS[from].decimals))}>
                  Balance {fmtNum(Number(balIn) / 10 ** TOKENS[from].decimals, 2)} · Max
                </button>
              )}
            </div>
            <div className="mt-2 flex items-center gap-3">
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) => /^\d*\.?\d*$/.test(e.target.value) && setAmount(e.target.value)}
                className="num w-full min-w-0 bg-transparent text-4xl font-semibold tracking-tight outline-none placeholder:text-white/20"
                placeholder="0"
                aria-label="Amount"
              />
              <TokenSelect value={from} onChange={setFrom} exclude={to} />
            </div>
          </div>

          <div className="relative z-10 -my-3 flex justify-center">
            <button
              onClick={() => {
                setFrom(to);
                setTo(from);
              }}
              className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-elev text-white/70 transition hover:rotate-180 hover:text-white"
              aria-label="Flip currencies"
            >
              ⇅
            </button>
          </div>

          {/* They receive */}
          <div className="rounded-2xl bg-black/30 p-4">
            <div className="flex items-center justify-between text-xs text-white/45">
              <span>{mode === "send" ? "They receive" : "You receive"}</span>
              {isConnected && mode === "swap" && <span className="num">Balance {fmtNum(Number(balOut) / 1e6, 2)}</span>}
            </div>
            <div className="mt-2 flex items-center gap-3">
              <div className="num w-full truncate text-4xl font-semibold tracking-tight">
                {isLoading ? <span className="animate-pulse text-white/30">…</span> : quote ? fmtNum(quote.out, 2) : <span className="text-white/20">0</span>}
              </div>
              <TokenSelect value={to} onChange={setTo} exclude={from} />
            </div>
          </div>

          {mode === "send" && (
            <div className="mt-3 rounded-2xl bg-black/30 p-4">
              <label className="text-xs text-white/45" htmlFor="recipient">
                To
              </label>
              <input
                id="recipient"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder={address ? "0x… (leave empty to send to yourself)" : "0x… recipient address"}
                className="num mt-1 w-full bg-transparent text-sm outline-none placeholder:text-white/25"
              />
              {!recipientValid && <div className="mt-1 text-xs text-bad">That doesn&apos;t look like a valid address.</div>}
            </div>
          )}

          {/* Quote details */}
          <AnimatePresence>
            {quote && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                <div className="mt-3 space-y-2.5 rounded-2xl border border-white/[0.06] p-4 text-sm">
                  <Row label="Rate">
                    <span className="num">
                      1 {TOKENS[from].code} = {fmtNum(quote.rate, 4)} {TOKENS[to].code}
                    </span>
                  </Row>
                  <Row label="Mid-market (oracle)">
                    <span className="num text-white/60">{fmtNum(quote.midRate, 4)}</span>
                  </Row>
                  <Row label="Spread">
                    <SpreadTooltip q={quote} />
                  </Row>
                  <Row label="Fee">
                    <span className="num text-teal">{fmtUsd(quote.feeUsd, 4)}</span>
                  </Row>
                  <Row label="Markets">
                    <span className="flex gap-1.5">
                      <MarketPill code={TOKENS[from].code} open={quote.marketOpenIn} />
                      <MarketPill code={TOKENS[to].code} open={quote.marketOpenOut} />
                    </span>
                  </Row>
                  <Row label="Max slippage">
                    <span className="flex gap-1">
                      {SLIPPAGES.map((s) => (
                        <button
                          key={s}
                          onClick={() => setSlip(s)}
                          className={`num rounded-lg px-2 py-0.5 text-xs transition ${slip === s ? "bg-white/15 text-white" : "text-white/45 hover:text-white"}`}
                        >
                          {s / 100}%
                        </button>
                      ))}
                    </span>
                  </Row>
                  {(!quote.marketOpenIn || !quote.marketOpenOut) && (
                    <div className="rounded-xl bg-warn/10 px-3 py-2 text-xs text-warn">
                      FX markets are closed, so prices can&apos;t refresh. Meridian adds an honest premium instead of
                      pretending, and caps trade size until markets reopen.
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          {healing && amountIn > 0n && (
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-white/[0.04] px-4 py-3 text-sm text-white/60">
              <span className="h-2 w-2 animate-pulse rounded-full bg-teal" />
              Refreshing live prices from the oracle…
            </div>
          )}
          {error && amountIn > 0n && <div className="mt-3 rounded-2xl bg-bad/10 px-4 py-3 text-sm text-bad">{error}</div>}

          <div className="mt-4">
            {!isConnected ? (
              <div className="flex flex-col items-center gap-2">
                <ConnectButton />
                <span className="text-xs text-white/40">Sign in with a passkey to send. No seed phrase.</span>
              </div>
            ) : (
              <button
                className="btn-primary w-full !py-4 text-base"
                disabled={!quote || insufficient || tooLarge || !recipientValid || state.status === "pending"}
                onClick={submit}
              >
                {state.status === "pending"
                  ? "Confirm in your wallet…"
                  : insufficient
                    ? `Not enough ${TOKENS[from].symbol}. Tap "Get test funds" above`
                    : mode === "send"
                      ? `Send ${amount || 0} ${TOKENS[from].code} → ${TOKENS[to].region}`
                      : `Swap to ${TOKENS[to].code}`}
              </button>
            )}
          </div>
        </div>

        <AnimatePresence>
          {done && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-[2rem] bg-bg/95 p-8 text-center backdrop-blur-xl"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 260, damping: 16 }}
                className="grid h-16 w-16 place-items-center rounded-full bg-good/15 text-3xl text-good"
              >
                ✓
              </motion.div>
              <div className="mt-6 text-sm text-white/50">Delivered</div>
              <div className="num mt-1 text-4xl font-semibold tracking-tight">
                {fmtNum(done.out, 2)} {TOKENS[to].code}
              </div>
              <div className="mt-2 text-sm text-white/55">
                for <span className="num text-teal">{fmtUsd(done.fee, 2)}</span> · about a second · on Base
              </div>
              <a href={txUrl(done.hash)} target="_blank" rel="noreferrer" className="num mt-4 text-xs text-white/45 hover:text-teal">
                {shortHash(done.hash)} on BaseScan ↗
              </a>
              <div className="mt-8 flex w-full flex-col gap-2">
                <button
                  className="btn-primary w-full"
                  onClick={() =>
                    share({
                      amountIn: fmtNum(done.amountIn, 2),
                      codeIn: TOKENS[from].code,
                      amountOut: fmtNum(done.out, 2),
                      codeOut: TOKENS[to].code,
                      fee: fmtUsd(done.fee, 2),
                      saved: fmtUsd(done.amountIn * BANK_RATE - done.fee, 2),
                      hash: done.hash,
                    })
                  }
                >
                  Download share card
                </button>
                <button className="btn-ghost w-full" onClick={() => setDone(null)}>
                  Send another
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <TxToast state={state.status === "error" ? state : { status: "idle" }} onClose={reset} />
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-white/45">{label}</span>
      {children}
    </div>
  );
}

function MarketPill({ code, open }: { code: string; open: boolean }) {
  return (
    <span className={`chip !py-0.5 ${open ? "" : "!border-warn/30 !text-warn"}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${open ? "bg-good" : "bg-warn"}`} />
      {code} {open ? "open" : "closed"}
    </span>
  );
}

function SavingsRow({ label, value, muted }: { label: string; value?: number; muted?: boolean }) {
  return (
    <div className={`flex items-center justify-between rounded-2xl px-4 py-3 ${muted ? "bg-white/[0.02]" : "bg-gradient-to-r from-teal/15 to-blue/5 ring-1 ring-teal/20"}`}>
      <span className={muted ? "text-white/55" : "font-medium"}>{label}</span>
      <span className={`num text-lg font-semibold ${muted ? "text-white/45 line-through decoration-white/20" : "text-gradient"}`}>
        {value === undefined ? "—" : fmtUsd(value, 2)}
      </span>
    </div>
  );
}

function TokenSelect({ value, onChange, exclude }: { value: TokenKey; onChange: (k: TokenKey) => void; exclude: TokenKey }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex shrink-0 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] py-1.5 pl-1.5 pr-3 transition hover:bg-white/10"
      >
        <CurrencyBadge k={value} size={26} />
        <span className="font-medium">{TOKENS[value].code}</span>
        <span className="text-white/40">▾</span>
      </button>
      {open && (
        <div className="glass-strong absolute right-0 top-12 z-30 w-60 rounded-2xl p-1.5 shadow-2xl">
          {TOKEN_LIST.filter((t) => t.key !== exclude).map((t) => (
            <button
              key={t.key}
              onClick={() => {
                onChange(t.key);
                setOpen(false);
              }}
              className={`flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition hover:bg-white/5 ${t.key === value ? "bg-white/5" : ""}`}
            >
              <CurrencyBadge k={t.key} size={28} />
              <span>
                <span className="block text-sm font-medium">{t.name}</span>
                <span className="block text-xs text-white/45">
                  {t.code} · {t.region}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
