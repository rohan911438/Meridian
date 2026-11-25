"use client";

import { useQuote } from "@/lib/useQuote";
import { fmtUsd } from "@/lib/format";

export function Comparison() {
  const { quote } = useQuote("USDC", "MXN", 200_000_000n);
  const rows = [
    { name: "Traditional bank", cost: 200 * 0.06, markup: "≈ 3–5% FX markup + wire fee", time: "1–3 business days", hi: false },
    { name: "Remittance fintech", cost: 200 * 0.015, markup: "≈ 0.5–1% markup + fee", time: "Minutes to 1 day", hi: false },
    {
      name: "Meridian",
      cost: quote?.feeUsd ?? 0.42,
      markup: quote ? `${quote.spread.total} bps all-in, at the oracle rate` : "live oracle rate",
      time: "Seconds, 24/7",
      hi: true,
    },
  ];
  return (
    <div className="overflow-hidden rounded-3xl border border-white/[0.08]">
      <div className="grid grid-cols-[1.2fr_1fr] gap-4 border-b border-white/[0.06] bg-white/[0.02] px-5 py-3 text-xs text-white/45 md:grid-cols-[1.3fr_0.8fr_1.5fr_1fr]">
        <span>Sending $200 to Mexico</span>
        <span className="text-right md:text-left">Cost</span>
        <span className="hidden md:block">How you pay</span>
        <span className="hidden md:block">Arrives</span>
      </div>
      {rows.map((r) => (
        <div
          key={r.name}
          className={`grid grid-cols-[1.2fr_1fr] items-center gap-4 px-5 py-5 md:grid-cols-[1.3fr_0.8fr_1.5fr_1fr] ${
            r.hi ? "bg-gradient-to-r from-teal/[0.10] via-blue/[0.06] to-transparent" : "border-b border-white/[0.04]"
          }`}
        >
          <span className={`font-medium ${r.hi ? "text-white" : "text-white/70"}`}>
            {r.hi && <span className="mr-2 text-teal">●</span>}
            {r.name}
          </span>
          <span className={`num text-right text-2xl font-semibold md:text-left ${r.hi ? "text-gradient" : "text-white/60"}`}>
            {fmtUsd(r.cost)}
          </span>
          <span className="hidden text-sm text-white/55 md:block">{r.markup}</span>
          <span className="hidden text-sm text-white/55 md:block">{r.time}</span>
        </div>
      ))}
      <div className="px-5 py-3 text-[11px] text-white/35">
        Bank and fintech figures are typical-range estimates for US→MX corridors (World Bank Remittance Prices Worldwide).
        Meridian&apos;s figure is a live on-chain quote on Base Sepolia.
      </div>
    </div>
  );
}
