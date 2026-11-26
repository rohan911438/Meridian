"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { LogoMark } from "./Logo";
import { ADDR, addrUrl } from "@/lib/tokens";
import { Magnetic } from "./fx/Kinetic";

const REPO = "https://github.com/rohan911438/Meridian";
const WORD = "Meridian".split("");

/** NYSE regular session in New York time: Mon–Fri 9:30–16:00 (holidays are handled on-chain; this is the ambient clock). */
function useNy() {
  const [t, setT] = useState<{ clock: string; open: boolean } | null>(null);
  useEffect(() => {
    const tick = () => {
      const d = new Date();
      const p = Object.fromEntries(
        new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
          .formatToParts(d)
          .map((x) => [x.type, x.value]),
      );
      const h = Number(p.hour) % 24;
      const mins = h * 60 + Number(p.minute);
      const weekday = !["Sat", "Sun"].includes(p.weekday);
      setT({ clock: `${String(h).padStart(2, "0")}:${p.minute}:${p.second}`, open: weekday && mins >= 570 && mins < 960 });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return t;
}

export function Footer() {
  const ny = useNy();
  return (
    <footer className="relative mt-32 overflow-hidden border-t border-white/[0.06]">
      <div className="pointer-events-none absolute inset-x-0 -top-40 h-80 bg-[radial-gradient(60%_60%_at_50%_100%,rgba(94,234,212,0.12),transparent)]" />

      <div className="relative mx-auto max-w-page px-4 pt-24 sm:px-6">
        {/* Big closing statement */}
        <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:items-end">
          <motion.h2
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            className="text-[clamp(2.4rem,6vw,5rem)] font-semibold leading-[0.95] tracking-tightest"
          >
            Wall Street sleeps.
            <br />
            <span className="font-serif font-normal italic text-shimmer">Your money doesn&apos;t have to.</span>
          </motion.h2>

          <div className="glass-strong rounded-3xl p-5">
            <div className="flex items-center justify-between">
              <span className="label">New York</span>
              <span className="num font-mono text-lg text-white/85">{ny?.clock ?? "--:--:--"}</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3">
                <div className="text-[11px] uppercase tracking-wider text-white/40">NYSE</div>
                <div className="mt-1 flex items-center gap-2 font-medium">
                  <span className={`h-2 w-2 rounded-full ${ny?.open ? "live-dot bg-good" : "bg-warn"}`} />
                  {ny ? (ny.open ? "Open" : "Closed") : "…"}
                </div>
              </div>
              <div className="rounded-2xl border border-teal/20 bg-teal/[0.06] p-3">
                <div className="text-[11px] uppercase tracking-wider text-teal/70">Meridian</div>
                <div className="mt-1 flex items-center gap-2 font-medium">
                  <span className="live-dot h-2 w-2 rounded-full bg-good" />
                  Open · always
                </div>
              </div>
            </div>
            <Magnetic className="mt-4 w-full" strength={0.12}>
              <Link href="/stocks" className="btn-primary w-full !py-3">
                Trade while they sleep →
              </Link>
            </Magnetic>
          </div>
        </div>

        {/* Link grid */}
        <div className="mt-20 grid gap-12 border-t border-white/[0.06] pt-12 sm:grid-cols-2 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <LogoMark size={36} />
            <p className="mt-5 max-w-xs font-serif text-2xl leading-snug text-white/90">
              Money should move like messages do. <span className="italic text-white/50">Everywhere, instantly, fairly.</span>
            </p>
          </div>
          <FooterCol
            title="Product"
            links={[
              ["Stocks, 24/7", "/stocks"],
              ["Send money", "/send"],
              ["Earn yield", "/vault"],
              ["Markets", "/markets"],
              ["Stake $MRD", "/stake"],
            ]}
          />
          <FooterCol
            title="Proof"
            links={[
              ["Every transaction", "/proof"],
              ["Pool contract", addrUrl(ADDR.pool)],
              ["Verified source", `https://repo.sourcify.dev/84532/${ADDR.pool}`],
              ["Quote API", "/api/quote?in=USDC&out=TSLA&amount=500"],
            ]}
          />
          <FooterCol
            title="Build"
            links={[
              ["GitHub", REPO],
              ["Docs", `${REPO}/tree/main/docs`],
              ["Stock Desk design", `${REPO}/blob/main/docs/09-stock-desk.md`],
              ["Architecture", `${REPO}/blob/main/docs/04-architecture.md`],
            ]}
          />
        </div>
      </div>

      {/* Giant wordmark: letters rise in, and light up under the cursor */}
      <div className="relative mt-16 select-none overflow-hidden px-2" aria-hidden>
        <div className="flex justify-center font-serif text-[23vw] leading-[0.78] tracking-tightest md:text-[19vw]">
          {WORD.map((ch, i) => (
            <motion.span
              key={i}
              initial={{ y: "60%", opacity: 0 }}
              whileInView={{ y: "0%", opacity: 1 }}
              viewport={{ once: true, margin: "0px 0px -40px 0px" }}
              transition={{ duration: 1, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
              whileHover={{ y: "-8%", transition: { type: "spring", stiffness: 300, damping: 14 } }}
              className="inline-block bg-gradient-to-b from-white/25 to-white/[0.02] bg-clip-text text-transparent transition-[background-image] duration-300 hover:from-teal hover:to-violet/20"
            >
              {ch}
            </motion.span>
          ))}
        </div>
      </div>

      <div className="relative mx-auto flex max-w-page flex-col justify-between gap-3 border-t border-white/[0.06] px-4 py-6 text-xs text-white/40 sm:flex-row sm:px-6">
        <span>Built on Base · Testnet demo. Test tokens have no value. Stock tokens are testnet mirrors, not securities.</span>
        <span>© {new Date().getFullYear()} Meridian · Not financial advice.</span>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <div className="label mb-4">{title}</div>
      <ul className="space-y-2.5">
        {links.map(([label, href]) => (
          <li key={label}>
            {href.startsWith("/") && !href.startsWith("/api") ? (
              <Link href={href} className="group inline-flex items-center gap-1 text-sm text-white/65 transition hover:text-white">
                <span className="h-px w-0 bg-teal transition-all duration-300 group-hover:w-3" />
                {label}
              </Link>
            ) : (
              <a href={href} target="_blank" rel="noreferrer" className="group inline-flex items-center gap-1 text-sm text-white/65 transition hover:text-white">
                <span className="h-px w-0 bg-teal transition-all duration-300 group-hover:w-3" />
                {label} <span className="text-white/30 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5">↗</span>
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
