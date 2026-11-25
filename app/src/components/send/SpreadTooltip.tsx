"use client";

import { useState } from "react";
import type { QuoteView } from "@/lib/useQuote";

const ROWS: [keyof QuoteView["spread"], string, string][] = [
  ["base", "Base", "Fixed per-currency spread"],
  ["closed", "Market closed", "FX market is shut, so the price can't refresh"],
  ["confidence", "Oracle confidence", "Uncertainty reported by the oracle"],
  ["stale", "Price age", "Premium as the last price ages"],
  ["skew", "Inventory balance", "Keeps the desk balanced"],
];

export function SpreadTooltip({ q }: { q: QuoteView }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="num inline-flex items-center gap-1 underline decoration-white/20 decoration-dotted underline-offset-4 hover:decoration-white/60"
      >
        {q.spread.total} bps <span className="text-white/40">ⓘ</span>
      </button>
      {open && (
        <span className="glass-strong absolute bottom-7 right-0 z-30 w-72 rounded-2xl p-4 text-left shadow-2xl">
          <span className="label block">Why this spread</span>
          <span className="mt-3 block space-y-2">
            {ROWS.map(([k, label, hint]) => (
              <span key={k} className={`flex items-start justify-between gap-3 text-xs ${q.spread[k] ? "text-white/85" : "text-white/35"}`}>
                <span>
                  {label}
                  <span className="block text-[11px] text-white/40">{hint}</span>
                </span>
                <span className="num">{q.spread[k]} bps</span>
              </span>
            ))}
          </span>
          <span className="mt-3 flex justify-between border-t border-white/10 pt-2 text-xs font-medium">
            <span>Total (capped at max)</span>
            <span className="num">{q.spread.total} bps</span>
          </span>
        </span>
      )}
    </span>
  );
}
