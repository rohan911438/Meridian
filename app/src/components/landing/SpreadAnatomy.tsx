"use client";

import { motion } from "framer-motion";
import { useState } from "react";

const PARTS = [
  { key: "base", label: "Base", bps: 10, color: "#60A5FA", desc: "A small fixed spread per currency. Tighter for deep markets like EUR, wider for thinner ones." },
  { key: "closed", label: "Market closed", bps: 25, color: "#FBBF24", desc: "When FX markets close for the weekend, the price can't be refreshed, so the spread widens honestly instead of pretending." },
  { key: "conf", label: "Confidence", bps: 1, color: "#A78BFA", desc: "Oracles report how sure they are. Less certainty means a wider spread. Beyond a hard limit, Meridian refuses to trade." },
  { key: "stale", label: "Staleness", bps: 0, color: "#F87171", desc: "Every minute a price ages, the premium ticks up. Past the hard limit, the swap reverts on-chain." },
  { key: "skew", label: "Inventory", bps: 10, color: "#5EEAD4", desc: "If everyone buys pesos, pesos get slightly pricier. This keeps the desk balanced without a human trader." },
];

export function SpreadAnatomy() {
  const [active, setActive] = useState("closed");
  const total = PARTS.reduce((s, p) => s + p.bps, 0);
  const a = PARTS.find((p) => p.key === active)!;
  return (
    <div className="glass rounded-3xl p-6 md:p-8">
      <div className="flex items-baseline justify-between">
        <div className="label">Anatomy of a spread · USD → MXN, market closed</div>
        <div className="num text-sm text-white/50">{total} bps total</div>
      </div>
      <div className="mt-6 flex h-14 w-full overflow-hidden rounded-2xl ring-1 ring-white/10">
        {PARTS.filter((p) => p.bps > 0).map((p, i) => (
          <motion.button
            key={p.key}
            onMouseEnter={() => setActive(p.key)}
            onFocus={() => setActive(p.key)}
            onClick={() => setActive(p.key)}
            initial={{ width: 0 }}
            whileInView={{ width: `${(p.bps / total) * 100}%` }}
            viewport={{ once: true }}
            transition={{ delay: 0.15 * i, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            className="relative h-full min-w-[6px] outline-none"
            style={{ background: p.color, opacity: active === p.key ? 1 : 0.45 }}
            aria-label={`${p.label}: ${p.bps} bps`}
          >
            {p.bps >= 8 && <span className="num absolute inset-0 grid place-items-center text-xs font-semibold text-black/80">{p.bps}</span>}
          </motion.button>
        ))}
      </div>
      <div className="mt-6 grid gap-6 md:grid-cols-[1fr_1.4fr]">
        <div className="flex flex-wrap gap-2">
          {PARTS.map((p) => (
            <button
              key={p.key}
              onClick={() => setActive(p.key)}
              className={`chip transition ${active === p.key ? "!border-white/30 !text-white" : ""}`}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
              {p.label} <span className="num text-white/40">{p.bps}</span>
            </button>
          ))}
        </div>
        <motion.p key={a.key} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="text-[15px] leading-relaxed text-white/70">
          <span className="font-medium text-white">{a.label}.</span> {a.desc}
        </motion.p>
      </div>
      <p className="mt-6 border-t border-white/[0.06] pt-4 text-xs text-white/40">
        Every quote returns this breakdown on-chain (<code className="text-white/60">SpreadBreakdown</code>), so the app can
        explain every basis point you pay.
      </p>
    </div>
  );
}
