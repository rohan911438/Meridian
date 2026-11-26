"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useStockDesk } from "@/lib/useStockDesk";
import { SESSION, closedReason, countdown } from "@/lib/stocks";
import { fmtUsd } from "@/lib/format";
import { Reveal } from "@/components/ui/Reveal";
import { WeekStrip } from "./WeekStrip";
import { CountUp, SplitText } from "@/components/fx/Kinetic";

/** Landing section: the stock market goes dark ~80% of the week; Meridian keeps quoting, honestly. */
export function StockMoment() {
  const { data } = useStockDesk();
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  const open = data?.session === 2;
  const tsla = data?.stocks.find((s) => s.key === "TSLA");
  const label = data ? (data.session === 0 ? closedReason(now) : SESSION[data.session]) : "Reading the chain…";

  const stats = [
    { big: "80%", t: "of the week, Wall Street is dark", b: "The regular session is 32.5 hours out of 168. Tokenized stocks trade through the other 135.5 on prices that stopped moving." },
    { big: "√t", t: "gap risk, priced like uncertainty", b: "The band widens with the square root of the hours since the close, so a Sunday trade pays for a whole weekend of news and a Tuesday-night trade doesn't." },
    { big: "0", t: "keepers deciding if it's open", b: "The NYSE calendar lives in the contract: daylight saving, holidays, early closes. block.timestamp is the only input." },
  ];

  return (
    <section className="relative overflow-hidden border-y border-white/[0.06]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_70%_at_80%_20%,rgba(251,191,36,0.08),transparent_60%)]" />
      <div className="relative mx-auto max-w-page px-4 py-28 sm:px-6">
        <div className="grid gap-12 lg:grid-cols-[1.1fr_1fr] lg:items-end">
          <Reveal className="max-w-2xl">
            <div className="label">New · Stock Desk</div>
            <h2 className="mt-4 text-[clamp(2rem,4.5vw,3.5rem)] font-semibold leading-[1.02] tracking-tightest">
              <SplitText text="The stock market closes at 4pm." />{" "}
              <SplitText text="Base doesn't." delay={0.35} wordClassName="font-serif font-normal italic text-white/60" />
            </h2>
            <p className="mt-5 text-lg leading-relaxed text-white/55">
              Tokenized stocks made Apple and Tesla tradable on a Saturday. Nobody made them priceable on a Saturday. Meridian
              does: an LP-owned desk that quotes tokenized equities around the clock and charges, to the basis point, for the
              hours the market can&apos;t see.
            </p>
          </Reveal>

          <Reveal delay={0.1}>
            <Link href="/stocks" className="glass-strong beam group block rounded-3xl p-6 transition duration-500 hover:-translate-y-1">
              <div className="flex items-center justify-between">
                <span className="label">NYSE right now · read from the contract</span>
                <span className="text-white/35 transition group-hover:translate-x-1 group-hover:text-white">→</span>
              </div>
              <div className="mt-4 flex items-center gap-3">
                <span className={`live-dot h-2.5 w-2.5 rounded-full ${open ? "bg-good" : "bg-warn"}`} />
                <span className="text-2xl font-semibold tracking-tight">{label}</span>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-3 text-sm">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-white/35">{open ? "Session" : "Opens in"}</div>
                  <div className="num mt-1 font-semibold">{data ? (open ? "Live" : countdown(data.nextOpenAt - now)) : "—"}</div>
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-white/35">Gap risk</div>
                  <div className={`num mt-1 font-semibold ${open ? "" : "text-warn"}`}>{data ? `${data.gapBps} bps` : "—"}</div>
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-white/35">mTSLA</div>
                  <div className="num mt-1 font-semibold">{tsla ? fmtUsd(tsla.price, 2) : "—"}</div>
                </div>
              </div>
              <div className="mt-5 text-sm text-teal">Trade tokenized stocks 24/7 →</div>
            </Link>
          </Reveal>
        </div>

        <Reveal className="mt-14">
          <WeekStrip />
        </Reveal>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {stats.map((s, i) => (
            <Reveal key={s.t} delay={i * 0.08} className="glass rounded-3xl p-7">
              <div className="text-shimmer font-serif text-6xl leading-none">
                <CountUp value={s.big} />
              </div>
              <div className="mt-6 text-lg font-medium">{s.t}</div>
              <p className="mt-2 text-[15px] leading-relaxed text-white/55">{s.b}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
