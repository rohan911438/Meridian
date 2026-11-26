"use client";

import { usePool, oracleHealth, type AssetState } from "@/lib/usePool";
import { useQuote } from "@/lib/useQuote";
import { fmtCompactUsd, fmtNum } from "@/lib/format";
import { TOKENS } from "@/lib/tokens";
import { useStats } from "@/lib/useStats";
import { CountUp } from "@/components/fx/Kinetic";

export function LiveStats() {
  const { data } = usePool();
  const { quote } = useQuote("USDC", "MXN", 200_000_000n);
  const { data: idx } = useStats();
  const stats = [
    { label: "Liquidity in the desk", value: data ? fmtCompactUsd(data.navUsd) : "—", hint: "Live vault NAV" },
    { label: "USD → MXN spread", value: quote ? `${quote.spread.total} bps` : "—", hint: "Live, all-in" },
    { label: "Volume settled", value: idx ? fmtCompactUsd(idx.volumeUsd) : "—", hint: idx ? `${idx.swaps} swaps · ${idx.traders} traders` : "Indexed onchain" },
    { label: "Spread earned", value: idx ? `$${idx.feesUsd.toFixed(2)}` : "—", hint: "Paid by traders to the desk" },
  ];

  return (
    <section className="relative border-y border-white/[0.06] bg-white/[0.015]">
      <div className="mx-auto grid max-w-page grid-cols-2 gap-px px-4 sm:px-6 md:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="py-8 md:py-10">
            <div className="label">{s.label}</div>
            <div className="num mt-2 text-3xl font-semibold tracking-tight md:text-4xl">
              <CountUp value={s.value} />
            </div>
            <div className="mt-1 text-xs text-white/40">{s.hint}</div>
          </div>
        ))}
      </div>
      <RateTape assets={data?.assets} />
    </section>
  );
}

function RateTape({ assets }: { assets?: AssetState[] }) {
  const items = (assets ?? []).filter((a) => a.key !== "USDC");
  if (!items.length) return null;
  const row = [...items, ...items, ...items, ...items];
  return (
    <div className="relative overflow-hidden border-t border-white/[0.06] py-3 [mask-image:linear-gradient(90deg,transparent,black_10%,black_90%,transparent)]">
      <div className="animate-marquee flex w-max gap-10 whitespace-nowrap">
        {[...row, ...row].map((a, i) => {
          const h = oracleHealth(a);
          return (
            <span key={i} className="num flex items-center gap-2 text-sm text-white/60">
              <span className="text-white/90">USD/{TOKENS[a.key].code}</span>
              {fmtNum(1 / a.price, 4)}
              <span
                className={`h-1.5 w-1.5 rounded-full ${h.tone === "good" ? "bg-good" : h.tone === "warn" ? "bg-warn" : "bg-bad"}`}
              />
              <span className="text-xs text-white/35">{a.marketOpen ? "market open" : "market closed"}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
