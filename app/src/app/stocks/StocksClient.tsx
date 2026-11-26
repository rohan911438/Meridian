"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useAccount, useReadContracts } from "wagmi";
import { erc20Abi } from "viem";
import { poolAbi } from "@/lib/generated";
import { TOKENS, addrUrl } from "@/lib/tokens";
import { STOCKS, STOCK_LIST, STOCK_ADDR, SESSION, closedReason, countdown, type StockKey } from "@/lib/stocks";
import { useStockDesk, useStockQuote, type StockDesk } from "@/lib/useStockDesk";
import { useExecute } from "@/lib/useExecute";
import { fmtNum, fmtUsd, toUnits, ago } from "@/lib/format";
import { ConnectButton } from "@/components/ConnectButton";
import { TxToast } from "@/components/TxToast";
import { Reveal } from "@/components/ui/Reveal";
import { SplitText } from "@/components/fx/Kinetic";

function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function StocksClient() {
  const { data: desk, refetch } = useStockDesk();
  const [sel, setSel] = useState<StockKey>("TSLA");

  return (
    <div className="mx-auto max-w-page px-4 py-12 sm:px-6 lg:py-20">
      <div className="grid gap-10 lg:grid-cols-[1fr_420px]">
        <div className="min-w-0">
          <div className="label">Stock Desk · tokenized US equities</div>
          <h1 className="mt-4 text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1] tracking-tightest">
            <SplitText text="The stock market closes." />
            <br />
            <SplitText text="Meridian doesn't." delay={0.25} wordClassName="font-serif font-normal italic text-shimmer pr-[0.06em]" />
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/55">
            Tokenized stocks trade on Base around the clock, but their prices only move when New York is open. Meridian
            quotes them 24/7 and charges honestly for the hours nobody can see: the longer the market has been dark, the
            wider the band. The contract reads the NYSE calendar itself, so nobody can pretend the market is open.
          </p>

          <SessionPanel desk={desk} />

          <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3">
            {STOCK_LIST.map((s) => {
              const st = desk?.stocks.find((x) => x.key === s.key);
              const active = sel === s.key;
              return (
                <button
                  key={s.key}
                  onClick={() => setSel(s.key)}
                  className={`glass group rounded-2xl p-4 text-left transition ${
                    active ? "ring-1 ring-teal/60" : "hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <StockTile k={s.key} />
                    {st?.frozen ? (
                      <span className="chip text-bad">Frozen</span>
                    ) : (
                      <span className="chip text-white/45">24/7</span>
                    )}
                  </div>
                  <div className="mt-4 text-sm text-white/50">{s.name}</div>
                  <div className="num mt-1 text-xl font-semibold">{st ? fmtUsd(st.price, 2) : "—"}</div>
                  <div className="mt-2 flex items-center justify-between text-xs text-white/40">
                    <span>±{st ? fmtNum(st.confBps, 0) : "—"} bps band</span>
                    <span>{st ? fmtUsd(st.valueUsd, 0) : ""} held</span>
                  </div>
                </button>
              );
            })}
          </div>

          <HowItPrices desk={desk} />
          <DeskVault desk={desk} onDone={refetch} />

          <p className="mt-10 max-w-2xl text-xs leading-relaxed text-white/35">
            Testnet only. mAAPL, mNVDA, mTSLA, mGOOGL, mMSFT and mAMZN are Base Sepolia test tokens that mirror the price
            of the matching Coinbase tokenized stocks on Base mainnet (Chainlink NAV feeds). They are not securities, carry
            no shareholder rights, and are not affiliated with Coinbase or the listed companies. Not available to US
            persons.
          </p>
        </div>

        <div className="lg:sticky lg:top-24 lg:self-start">
          <TradePanel k={sel} setK={setSel} desk={desk} onDone={refetch} />
        </div>
      </div>
    </div>
  );
}

function StockTile({ k, size = 40 }: { k: StockKey; size?: number }) {
  const s = STOCKS[k];
  return (
    <span
      className="grid place-items-center rounded-xl font-mono text-[11px] font-semibold"
      style={{ width: size, height: size, background: `${s.hex}1f`, color: s.hex, boxShadow: `inset 0 0 0 1px ${s.hex}40` }}
    >
      {k.slice(0, 4)}
    </span>
  );
}

// -------------------------------------------------------------------- session

function SessionPanel({ desk }: { desk?: StockDesk }) {
  const now = useNow();
  const open = desk?.session === 2;
  const label = desk ? (desk.session === 0 ? closedReason(now) : SESSION[desk.session]) : "Reading the chain…";
  const ny = new Date(now * 1000).toLocaleTimeString("en-US", {
    timeZone: "America/New_York",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const hours = desk && desk.lastCloseAt ? (now - desk.lastCloseAt) / 3600 : 0;

  return (
    <div className="glass-strong ring-gradient mt-10 overflow-hidden rounded-3xl">
      <div className="grid items-start gap-6 p-6 md:grid-cols-[1fr_1.1fr] md:p-8">
        <div>
          <div className="label">NYSE right now · decided on-chain</div>
          <div className="mt-4 flex items-center gap-3">
            <span className={`live-dot h-2.5 w-2.5 rounded-full ${open ? "bg-good" : "bg-warn"}`} />
            <span className="text-2xl font-semibold tracking-tight">{label}</span>
          </div>
          <div className="num mt-2 text-sm text-white/45">New York {ny}</div>

          <div className="mt-6 grid grid-cols-3 gap-3">
            <Mini k={open ? "Closes" : "Opens in"} v={desk ? (open ? "16:00 ET" : countdown(desk.nextOpenAt - now)) : "—"} />
            <Mini k="Last close" v={desk?.lastCloseAt ? ago(desk.lastCloseAt) : "—"} />
            <Mini k="Gap risk" v={desk ? `${desk.gapBps} bps` : "—"} tone={open ? undefined : "warn"} />
          </div>
          <p className="mt-5 text-sm leading-relaxed text-white/50">
            {open
              ? "Prices are live. Spreads are at their tightest and trade sizes at their largest."
              : `Prices are frozen at the last close while the world keeps moving. Every quote now carries a gap-risk band that grows with the square root of the hours since the close, and trade sizes are capped at $1,000.`}
          </p>
        </div>
        <GapCurve desk={desk} hours={open ? 0 : hours} />
      </div>
    </div>
  );
}

function GapCurve({ desk, hours }: { desk?: StockDesk; hours: number }) {
  const k = desk?.gapPerSqrtHourBps ?? 8;
  const cap = desk?.maxGapBps ?? 150;
  const H = 72;
  const W = 320;
  const Ht = 150;
  const yMax = Math.max(cap, k * Math.sqrt(H)) * 1.1;
  const pts = useMemo(() => {
    const p: string[] = [];
    for (let i = 0; i <= 72; i++) {
      const g = Math.min(cap, k * Math.sqrt(i));
      p.push(`${(i / H) * W},${Ht - (g / yMax) * Ht}`);
    }
    return p.join(" ");
  }, [k, cap, yMax]);
  const hx = Math.min(hours, H);
  const gy = Math.min(cap, k * Math.sqrt(hx));
  const marks = [
    { h: 17.5, t: "overnight" },
    { h: 65.5, t: "weekend" },
  ];
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-black/20 p-4">
      <div className="flex items-baseline justify-between">
        <div className="label">Gap-risk curve</div>
        <div className="num text-xs text-white/40">
          {k} bps × √hours · cap {cap}
        </div>
      </div>
      <svg viewBox={`-6 -10 ${W + 12} ${Ht + 34}`} className="mt-3 w-full" role="img" aria-label="Gap risk grows with the square root of hours since the close">
        <defs>
          <linearGradient id="gapfill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="rgb(var(--teal))" stopOpacity="0.35" />
            <stop offset="1" stopColor="rgb(var(--teal))" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={`0,${Ht} ${pts} ${W},${Ht}`} fill="url(#gapfill)" />
        <polyline points={pts} fill="none" stroke="rgb(var(--teal))" strokeWidth="2" />
        {marks.map((m) => (
          <g key={m.t}>
            <line x1={(m.h / H) * W} x2={(m.h / H) * W} y1={0} y2={Ht} stroke="white" strokeOpacity="0.08" strokeDasharray="3 4" />
            <text x={(m.h / H) * W + (m.h > H * 0.7 ? -4 : 4)} y={12} fontSize="10" textAnchor={m.h > H * 0.7 ? "end" : "start"} fill="white" fillOpacity="0.35">
              {m.t}
            </text>
          </g>
        ))}
        <line x1="0" x2={W} y1={Ht} y2={Ht} stroke="white" strokeOpacity="0.12" />
        {[0, 24, 48, 72].map((h) => (
          <text key={h} x={(h / H) * W} y={Ht + 16} fontSize="10" textAnchor="middle" fill="white" fillOpacity="0.35">
            {h}h
          </text>
        ))}
        {desk && (
          <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }}>
            <circle cx={(hx / H) * W} cy={Ht - (gy / yMax) * Ht} r="9" fill="rgb(var(--warn))" fillOpacity="0.2" />
            <circle cx={(hx / H) * W} cy={Ht - (gy / yMax) * Ht} r="4" fill="rgb(var(--warn))" />
            <text x={Math.min((hx / H) * W + 10, W - 40)} y={Math.max(Ht - (gy / yMax) * Ht - 10, 24)} fontSize="11" fill="white" fillOpacity="0.8">
              now · {Math.round(gy)} bps
            </text>
          </motion.g>
        )}
      </svg>
      <p className="mt-1 text-xs text-white/40">Hours since the last regular-session close →</p>
    </div>
  );
}

function Mini({ k, v, tone }: { k: string; v: string; tone?: "warn" }) {
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3">
      <div className="text-[11px] uppercase tracking-wider text-white/35">{k}</div>
      <div className={`num mt-1 text-base font-semibold ${tone === "warn" ? "text-warn" : ""}`}>{v}</div>
    </div>
  );
}

// -------------------------------------------------------------------- trade

function TradePanel({ k, setK, desk, onDone }: { k: StockKey; setK: (k: StockKey) => void; desk?: StockDesk; onDone: () => void }) {
  const { address, isConnected } = useAccount();
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [amount, setAmount] = useState("500");
  const { execute, state, reset } = useExecute();
  const stock = STOCKS[k];
  const st = desk?.stocks.find((x) => x.key === k);
  const usdc = TOKENS.USDC;

  const tokenIn = side === "buy" ? usdc.address : stock.address;
  const tokenOut = side === "buy" ? stock.address : usdc.address;
  const inDec = side === "buy" ? 6 : 8;
  const outDec = side === "buy" ? 8 : 6;
  const units = useMemo(() => toUnits(amount, inDec), [amount, inDec]);
  const { quote, error, tooLarge, isLoading } = useStockQuote(tokenIn, tokenOut, units, outDec);

  const user = useReadContracts({
    contracts: address
      ? [
          { address: usdc.address, abi: erc20Abi, functionName: "balanceOf", args: [address] },
          { address: stock.address, abi: erc20Abi, functionName: "balanceOf", args: [address] },
          { address: tokenIn, abi: erc20Abi, functionName: "allowance", args: [address, STOCK_ADDR.pool] },
        ]
      : [],
    query: { enabled: !!address, refetchInterval: 15_000 },
  });
  const usdcBal = (user.data?.[0]?.result as bigint | undefined) ?? 0n;
  const stockBal = (user.data?.[1]?.result as bigint | undefined) ?? 0n;
  const allowance = (user.data?.[2]?.result as bigint | undefined) ?? 0n;
  const bal = side === "buy" ? usdcBal : stockBal;
  const overBal = isConnected && units > bal;

  const s = quote?.spread;
  const gap = st?.gapBps ?? 0;
  const ev = st?.eventBps ?? 0;
  const feed = s ? Math.max(0, s.confidence - gap - ev) : 0;

  async function submit() {
    if (!address || !quote) return;
    const minOut = (quote.amountOut * 995n) / 1000n;
    const calls = [];
    if (allowance < units) calls.push({ address: tokenIn, abi: erc20Abi, functionName: "approve", args: [STOCK_ADDR.pool, units] });
    calls.push({ address: STOCK_ADDR.pool, abi: poolAbi, functionName: "swap", args: [tokenIn, tokenOut, units, minOut, address] });
    await execute(calls as never, side === "buy" ? `Buy ${stock.symbol}` : `Sell ${stock.symbol}`);
    user.refetch();
    onDone();
  }

  return (
    <div className="glass-strong ring-gradient beam rounded-[2rem] p-2">
      <div className="rounded-[1.6rem] bg-bg/60 p-5">
        <div className="grid grid-cols-2 gap-1 rounded-full bg-white/[0.04] p-1 text-sm">
          {(["buy", "sell"] as const).map((x) => (
            <button
              key={x}
              onClick={() => {
                setSide(x);
                setAmount(x === "buy" ? "500" : "1");
              }}
              className={`rounded-full py-2 capitalize transition ${side === x ? "bg-white/[0.1] text-white" : "text-white/50"}`}
            >
              {x}
            </button>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap gap-1.5">
          {STOCK_LIST.map((x) => (
            <button
              key={x.key}
              onClick={() => setK(x.key)}
              className={`rounded-full px-3 py-1 text-xs transition ${k === x.key ? "bg-white/[0.1] text-white" : "text-white/45 hover:text-white"}`}
            >
              {x.key}
            </button>
          ))}
        </div>

        <label className="mt-5 block rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
          <div className="flex justify-between text-xs text-white/40">
            <span>{side === "buy" ? "You pay (mUSDC)" : `You sell (${stock.symbol})`}</span>
            {isConnected && <span className="num">Balance {fmtNum(Number(bal) / 10 ** inDec, side === "buy" ? 2 : 4)}</span>}
          </div>
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            className="num mt-2 w-full bg-transparent text-3xl font-semibold outline-none"
            aria-label="Amount"
          />
        </label>

        <div className="mt-2 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
          <div className="text-xs text-white/40">{side === "buy" ? `You get (${stock.symbol})` : "You get (mUSDC)"}</div>
          <div className="num mt-2 text-3xl font-semibold">
            {quote ? fmtNum(quote.out, side === "buy" ? 5 : 2) : isLoading ? "…" : "—"}
          </div>
          {st && <div className="num mt-1 text-xs text-white/40">Oracle mid {fmtUsd(st.price, 2)} · updated {ago(st.updatedAt)}</div>}
        </div>

        {error && <div className="mt-3 rounded-xl border border-bad/30 bg-bad/10 p-3 text-sm text-bad">{error}</div>}

        {s && (
          <div className="mt-4 space-y-2 text-sm">
            <Row k="Base spread" v={s.base} />
            {s.closed > 0 && <Row k="Market closed" v={s.closed} tone="warn" />}
            {gap > 0 && <Row k="Gap risk (√ hours dark)" v={gap} tone="warn" />}
            {ev > 0 && <Row k="Earnings window" v={ev} tone="warn" />}
            <Row k="Feed confidence" v={feed} />
            {s.stale > 0 && <Row k="Staleness" v={s.stale} tone="warn" />}
            {s.skew > 0 && <Row k="Inventory balance" v={s.skew} />}
            <div className="flex items-center justify-between border-t border-white/[0.06] pt-2 font-semibold">
              <span>Total spread</span>
              <span className="num">
                {s.total} bps · {fmtUsd(quote!.feeUsd, 2)}
              </span>
            </div>
          </div>
        )}

        <div className="mt-5">
          {!isConnected ? (
            <ConnectButton />
          ) : (
            <button
              className="btn-primary w-full justify-center"
              disabled={!quote || overBal || tooLarge || state.status === "pending"}
              onClick={submit}
            >
              {state.status === "pending"
                ? "Confirming…"
                : overBal
                  ? side === "buy"
                    ? "Not enough mUSDC (get test funds above)"
                    : `Not enough ${stock.symbol}`
                  : side === "buy"
                    ? `Buy ${stock.symbol}`
                    : `Sell ${stock.symbol}`}
            </button>
          )}
        </div>
        <p className="mt-3 text-center text-xs text-white/35">
          Approve and swap in one confirmation with a Smart Wallet. 0.5% slippage guard.
        </p>
      </div>
      <TxToast state={state} onClose={reset} successText={`${side === "buy" ? "Bought" : "Sold"} ${stock.symbol} on the Stock Desk.`} />
    </div>
  );
}

function Row({ k, v, tone }: { k: string; v: number; tone?: "warn" }) {
  return (
    <div className="flex items-center justify-between text-white/55">
      <span>{k}</span>
      <span className={`num ${tone === "warn" ? "text-warn" : ""}`}>{v} bps</span>
    </div>
  );
}

// -------------------------------------------------------------------- explainers

function HowItPrices({ desk }: { desk?: StockDesk }) {
  const items = [
    {
      n: "01",
      t: "The calendar lives on-chain",
      b: "EquitySessionOracle turns block.timestamp into New York time: daylight saving, holidays and early closes included. Regular session, pre-market, after-hours, overnight or closed is decided by code, not by a keeper.",
    },
    {
      n: "02",
      t: "Gap risk grows like uncertainty does",
      b: `Off-hours, the confidence band widens by ${desk?.gapPerSqrtHourBps ?? 8} bps × √hours since the close, capped at ${desk?.maxGapBps ?? 150}. A Tuesday-night trade pays a little; Monday's pre-market, after a whole weekend of news, pays the most.`,
    },
    {
      n: "03",
      t: "Frozen feeds never settle",
      b: "When Coinbase pauses a stock for a split or dividend, the keeper freezes it and every swap reverts until the feed resumes. Earnings windows add extra confidence. Both levers can only make trading safer.",
    },
  ];
  return (
    <Reveal>
      <div className="mt-6 glass rounded-3xl p-6">
        <div className="label">How the Stock Desk prices the dark hours</div>
        <div className="mt-5 grid gap-6 text-sm md:grid-cols-3">
          {items.map((i) => (
            <div key={i.n}>
              <div className="num text-xs text-teal">{i.n}</div>
              <div className="mt-2 font-semibold">{i.t}</div>
              <p className="mt-2 leading-relaxed text-white/50">{i.b}</p>
            </div>
          ))}
        </div>
      </div>
    </Reveal>
  );
}

function DeskVault({ desk, onDone }: { desk?: StockDesk; onDone: () => void }) {
  const { address, isConnected } = useAccount();
  const [amount, setAmount] = useState("1000");
  const { execute, state, reset } = useExecute();
  const units = useMemo(() => toUnits(amount, 6), [amount]);
  const user = useReadContracts({
    contracts: address
      ? [
          { address: STOCK_ADDR.pool, abi: poolAbi, functionName: "balanceOf", args: [address] },
          { address: TOKENS.USDC.address, abi: erc20Abi, functionName: "allowance", args: [address, STOCK_ADDR.pool] },
        ]
      : [],
    query: { enabled: !!address },
  });
  const shares = (user.data?.[0]?.result as bigint | undefined) ?? 0n;
  const allowance = (user.data?.[1]?.result as bigint | undefined) ?? 0n;
  const position = desk ? (Number(shares) / 1e12) * desk.sharePrice : 0;

  async function deposit() {
    if (!address) return;
    const calls = [];
    if (allowance < units) calls.push({ address: TOKENS.USDC.address, abi: erc20Abi, functionName: "approve", args: [STOCK_ADDR.pool, units] });
    calls.push({ address: STOCK_ADDR.pool, abi: poolAbi, functionName: "deposit", args: [units, address] });
    await execute(calls as never, "Deposit to Stock Desk");
    user.refetch();
    onDone();
  }

  return (
    <Reveal>
      <div className="mt-6 glass rounded-3xl p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="label">Stock Desk vault · separate from FX</div>
            <h3 className="mt-3 text-xl font-semibold tracking-tight">Own the desk that sells the weekend.</h3>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-white/50">
              Deposit USDC and earn the spread on every stock trade, including the premium traders pay for off-hours
              liquidity. FX LPs never carry equity risk; $MRD stakers back both desks.
            </p>
          </div>
          <a href={addrUrl(STOCK_ADDR.pool)} target="_blank" rel="noreferrer" className="text-xs text-white/40 underline-offset-4 hover:underline">
            Vault contract ↗
          </a>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-3">
          <Mini k="Vault NAV" v={desk ? fmtUsd(desk.navUsd, 0) : "—"} />
          <Mini k="Share price" v={desk ? fmtNum(desk.sharePrice, 4) : "—"} />
          <Mini k="Cash buffer" v={desk && desk.navUsd ? `${fmtNum((desk.usdcUsd / desk.navUsd) * 100, 0)}%` : "—"} />
        </div>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            className="num flex-1 rounded-full border border-white/10 bg-white/[0.02] px-5 py-3 outline-none"
            aria-label="Deposit amount in mUSDC"
          />
          {isConnected ? (
            <button className="btn-primary justify-center" disabled={!units || state.status === "pending"} onClick={deposit}>
              {state.status === "pending" ? "Confirming…" : "Deposit mUSDC"}
            </button>
          ) : (
            <ConnectButton />
          )}
        </div>
        {isConnected && shares > 0n && <div className="num mt-3 text-sm text-white/50">Your position ≈ {fmtUsd(position, 2)}</div>}
        <TxToast state={state} onClose={reset} successText="Deposited. You now own a slice of the Stock Desk." />
      </div>
    </Reveal>
  );
}
