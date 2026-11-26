"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useQuote } from "@/lib/useQuote";
import { fmtNum, fmtUsd } from "@/lib/format";
import { CurrencyBadge } from "../ui/CurrencyBadge";

const AMOUNT = 200_000_000n; // $200

/** Floating hero card: a live, on-chain quote for sending $200 to Mexico. */
export function LiveQuoteCard() {
  const { quote } = useQuote("USDC", "MXN", AMOUNT);
  const bank = 200 * 0.06;
  return (
    <motion.div
      initial={{ opacity: 0, y: 30, rotate: -2 }}
      animate={{ opacity: 1, y: 0, rotate: -2 }}
      transition={{ delay: 0.9, duration: 1, ease: [0.22, 1, 0.36, 1] }}
      className="glass-strong ring-gradient beam w-[290px] rounded-3xl p-5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]"
    >
      <div className="flex items-center justify-between">
        <span className="label">Live quote · onchain</span>
        <span className="chip !py-0.5">
          <span className="live-dot h-1.5 w-1.5 rounded-full bg-good" /> now
        </span>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <CurrencyBadge k="USDC" size={26} />
        <div className="num text-2xl font-semibold">$200</div>
        <span className="text-white/30">→</span>
        <CurrencyBadge k="MXN" size={26} />
      </div>
      <div className="num mt-3 text-[34px] font-semibold leading-none tracking-tight">
        {quote ? fmtNum(quote.out, 2) : "—"} <span className="text-base font-normal text-white/50">MXN</span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-xl bg-white/[0.04] p-2.5">
          <div className="text-white/45">Meridian fee</div>
          <div className="num mt-0.5 text-sm text-teal">{quote ? fmtUsd(quote.feeUsd) : "—"}</div>
        </div>
        <div className="rounded-xl bg-white/[0.04] p-2.5">
          <div className="text-white/45">Typical bank</div>
          <div className="num mt-0.5 text-sm text-white/70 line-through decoration-bad/70">{fmtUsd(bank)}</div>
        </div>
      </div>
      <Link href="/send" className="btn-primary mt-4 w-full">
        Send it →
      </Link>
    </motion.div>
  );
}
