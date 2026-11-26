"use client";

import { useState } from "react";
import { useAccount, useReadContract } from "wagmi";
import { keccak256, parseUnits, toHex } from "viem";
import { oracleAbi } from "@/lib/generated";
import { ADDR, TOKENS, TOKEN_LIST, txUrl, type TokenKey } from "@/lib/tokens";
import { usePool, oracleHealth, type AssetState } from "@/lib/usePool";
import { useQuote } from "@/lib/useQuote";
import { useSwapHistory, type SwapEvent } from "@/lib/useSwapHistory";
import { useExecute } from "@/lib/useExecute";
import { ago, fmtNum, shortHash } from "@/lib/format";
import { CurrencyBadge } from "@/components/ui/CurrencyBadge";
import { TxToast } from "@/components/TxToast";
import { SplitText } from "@/components/fx/Kinetic";

const KEEPER_ROLE = keccak256(toHex("KEEPER_ROLE"));

export function MarketsClient() {
  const { data: pool, refetch } = usePool();
  const { data: swaps } = useSwapHistory();
  const { address } = useAccount();
  const { data: isKeeper } = useReadContract({
    address: ADDR.oracle,
    abi: oracleAbi,
    functionName: "hasRole",
    args: address ? [KEEPER_ROLE, address] : undefined,
    query: { enabled: !!address },
  });
  const fx = pool?.assets.filter((a) => a.key !== "USDC") ?? [];

  return (
    <div className="mx-auto max-w-page px-4 py-12 sm:px-6 lg:py-20">
      <div className="label">Markets · oracle status</div>
      <h1 className="mt-4 max-w-3xl text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1] tracking-tightest">
        <SplitText text="Honest when markets are open." />
        <br />
        <SplitText text="More honest when they close." delay={0.25} wordClassName="font-serif font-normal italic text-shimmer pr-[0.06em]" />
      </h1>
      <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/55">
        Every currency&apos;s price, how fresh it is, and exactly what you&apos;d pay to trade it right now. If a price
        gets too old or too uncertain, the pool refuses the trade instead of guessing.
      </p>

      <div className="mt-12 overflow-hidden rounded-3xl border border-white/[0.08]">
        <div className="hidden grid-cols-[1.2fr_1fr_0.9fr_0.9fr_1fr_1.6fr] gap-4 border-b border-white/[0.06] bg-white/[0.02] px-6 py-3 text-xs text-white/45 md:grid">
          <span>Pair</span>
          <span>Oracle price</span>
          <span>Confidence</span>
          <span>Updated</span>
          <span>Spread · $1,000</span>
          <span>Status</span>
        </div>
        {fx.length === 0
          ? [0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse border-b border-white/[0.04] bg-white/[0.01]" />)
          : fx.map((a) => <MarketRow key={a.key} a={a} />)}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="glass rounded-3xl p-6">
          <div className="flex items-baseline justify-between">
            <div className="label">Spread paid on every swap</div>
            <div className="text-xs text-white/40">{swaps ? `${swaps.length} swaps onchain` : "reading chain…"}</div>
          </div>
          <SpreadChart swaps={swaps ?? []} />
        </div>
        <div className="glass rounded-3xl p-6">
          <div className="label">Recent swaps</div>
          <div className="mt-4 space-y-1">
            {(swaps ?? []).slice(0, 7).map((s) => (
              <a
                key={s.hash + s.from}
                href={txUrl(s.hash)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 text-sm transition hover:bg-white/[0.04]"
              >
                <span className="num">
                  {fmtNum(s.amountIn, 2)} {s.from} → {fmtNum(s.amountOut, 2)} {s.to}
                </span>
                <span className="num text-xs text-white/45">{s.spreadBps} bps ↗</span>
              </a>
            ))}
            {swaps && swaps.length === 0 && <div className="text-sm text-white/40">No swaps yet. Be the first.</div>}
          </div>
        </div>
      </div>

      {isKeeper && <KeeperPanel assets={fx} onDone={refetch} />}

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <Rule t="Market closed" b="When FX markets close (Fri 22:00 to Sun 22:00 UTC), prices can't update. Spreads widen and trade size is capped at $2,500." />
        <Rule t="Stale price" b="Each hour a price ages adds a premium. Past the hard limit (1h open, 72h closed), swaps revert with StalePrice." />
        <Rule t="Low confidence" b="If the oracle's uncertainty exceeds 1% of price, swaps revert with ConfidenceTooWide. No guessing, ever." />
      </div>
    </div>
  );
}

function MarketRow({ a }: { a: AssetState }) {
  const { quote, error } = useQuote("USDC", a.key, 1_000_000_000n);
  const h = oracleHealth(a);
  const reasons: string[] = [];
  if (quote) {
    if (quote.spread.closed) reasons.push(`+${quote.spread.closed} closed`);
    if (quote.spread.stale) reasons.push(`+${quote.spread.stale} age`);
    if (quote.spread.confidence) reasons.push(`+${quote.spread.confidence} confidence`);
    if (quote.spread.skew) reasons.push(`+${quote.spread.skew} inventory`);
  }
  return (
    <div className="grid grid-cols-2 items-center gap-4 border-b border-white/[0.04] px-6 py-5 last:border-0 md:grid-cols-[1.2fr_1fr_0.9fr_0.9fr_1fr_1.6fr]">
      <span className="flex items-center gap-3">
        <CurrencyBadge k={a.key} size={30} />
        <span>
          <span className="block font-medium">USD/{TOKENS[a.key].code}</span>
          <span className="block text-xs text-white/40">{TOKENS[a.key].region}</span>
        </span>
      </span>
      <span className="num text-right text-lg md:text-left">{fmtNum(1 / a.price, 4)}</span>
      <span className="num text-sm text-white/60">±{(a.confBps / 100).toFixed(2)}%</span>
      <span className="num text-sm text-white/60">{ago(a.updatedAt)}</span>
      <span className="num">
        {quote ? (
          <>
            <span className="text-lg font-semibold">{quote.spread.total}</span> <span className="text-xs text-white/40">bps</span>
            {reasons.length > 0 && <span className="block text-[11px] text-white/40">{reasons.join(" · ")}</span>}
          </>
        ) : error ? (
          <span className="text-sm text-bad">halted</span>
        ) : (
          "—"
        )}
      </span>
      <span className="col-span-2 flex items-center gap-2 text-sm md:col-span-1">
        <span className={`h-2 w-2 shrink-0 rounded-full ${h.tone === "good" ? "bg-good" : h.tone === "warn" ? "bg-warn" : "bg-bad"}`} />
        <span className={h.tone === "bad" ? "text-bad" : "text-white/70"}>{h.label}</span>
      </span>
    </div>
  );
}

function SpreadChart({ swaps }: { swaps: SwapEvent[] }) {
  const pts = [...swaps].reverse().slice(-40);
  if (pts.length < 2) return <div className="mt-6 grid h-48 place-items-center text-sm text-white/35">Waiting for swaps…</div>;
  const W = 600,
    H = 180,
    max = Math.max(60, ...pts.map((p) => p.spreadBps));
  const x = (i: number) => (i / (pts.length - 1)) * (W - 20) + 10;
  const y = (v: number) => H - 14 - (v / max) * (H - 30);
  const path = pts.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.spreadBps)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-6 h-48 w-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id="sg" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#5EEAD4" stopOpacity="0.35" />
          <stop offset="1" stopColor="#5EEAD4" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1="0" x2={W} y1={y(max * f)} y2={y(max * f)} stroke="rgba(255,255,255,0.06)" />
          <text x="4" y={y(max * f) - 4} className="fill-white/30 text-[10px]">
            {Math.round(max * f)} bps
          </text>
        </g>
      ))}
      <path d={`${path} L${x(pts.length - 1)},${H - 14} L${x(0)},${H - 14} Z`} fill="url(#sg)" />
      <path d={path} fill="none" stroke="#5EEAD4" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      {pts.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p.spreadBps)} r="3" fill={p.spreadBps > 30 ? "#FBBF24" : "#5EEAD4"}>
          <title>
            {p.from}→{p.to} {p.spreadBps} bps · {shortHash(p.hash)}
          </title>
        </circle>
      ))}
    </svg>
  );
}

function KeeperPanel({ assets, onDone }: { assets: AssetState[]; onDone: () => void }) {
  const [sel, setSel] = useState<TokenKey>("MXN");
  const { execute, state, reset } = useExecute();
  const a = assets.find((x) => x.key === sel);
  const tok = TOKENS[sel];
  const run = async (label: string, call: object) => {
    await execute([call] as never, label);
    onDone();
  };
  const push = (mult: number, confBps = 1) => {
    if (!a) return;
    const p = parseUnits((a.price * mult).toFixed(12), 18);
    return run(mult === 1 ? `Refresh ${tok.code} price` : `Nudge ${tok.code} ${mult > 1 ? "up" : "down"}`, {
      address: ADDR.oracle,
      abi: oracleAbi,
      functionName: "setPrice",
      args: [tok.address, p, (p * BigInt(confBps)) / 10_000n],
    });
  };
  return (
    <div className="mt-6 rounded-3xl border border-warn/25 bg-warn/[0.04] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="label !text-warn">Keeper controls · testnet demo</div>
          <p className="mt-1 text-sm text-white/55">You hold the keeper role. Changes are live onchain and visible on /send within one refresh.</p>
        </div>
        <div className="flex gap-1">
          {TOKEN_LIST.filter((t) => t.key !== "USDC").map((t) => (
            <button key={t.key} onClick={() => setSel(t.key)} className={`chip ${sel === t.key ? "!border-white/30 !text-white" : ""}`}>
              {t.code}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          className="btn-ghost"
          disabled={state.status === "pending"}
          onClick={() =>
            run(`${a?.marketOpen ? "Close" : "Open"} ${tok.code} market`, {
              address: ADDR.oracle,
              abi: oracleAbi,
              functionName: "setMarketOpen",
              args: [tok.address, !a?.marketOpen],
            })
          }
        >
          {a?.marketOpen ? "Close market" : "Open market"}
        </button>
        <button className="btn-ghost" disabled={state.status === "pending"} onClick={() => push(1)}>
          Refresh price (fresh)
        </button>
        <button className="btn-ghost" disabled={state.status === "pending"} onClick={() => push(1.005)}>
          Nudge +0.5%
        </button>
        <button className="btn-ghost" disabled={state.status === "pending"} onClick={() => push(0.995)}>
          Nudge −0.5%
        </button>
        <button className="btn-ghost" disabled={state.status === "pending"} onClick={() => push(1, 200)}>
          Widen confidence to 2% (halts)
        </button>
      </div>
      <p className="mt-3 text-xs text-white/40">
        Staleness happens on its own: stop refreshing and watch the age premium climb, then trading halt past the max age.
      </p>
      <TxToast state={state} onClose={reset} successText="Oracle updated." />
    </div>
  );
}

function Rule({ t, b }: { t: string; b: string }) {
  return (
    <div className="glass rounded-3xl p-6">
      <div className="font-medium">{t}</div>
      <p className="mt-2 text-sm leading-relaxed text-white/55">{b}</p>
    </div>
  );
}

