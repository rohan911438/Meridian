"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useBlockNumber } from "wagmi";
import { Logo } from "./Logo";
import { ConnectButton } from "./ConnectButton";
import { FaucetButton } from "./FaucetButton";

const NAV = [
  { href: "/send", label: "Send" },
  { href: "/stocks", label: "Stocks" },
  { href: "/vault", label: "Earn" },
  { href: "/markets", label: "Markets" },
  { href: "/stake", label: "Stake" },
  { href: "/proof", label: "Proof" },
];

export function Header() {
  const path = usePathname();
  const { data: block } = useBlockNumber({ watch: true, query: { refetchInterval: 4000 } });
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setMenu(false), [path]);

  return (
    <header
      className={`sticky top-0 z-50 transition-all duration-500 ${
        scrolled ? "border-b border-white/[0.06] bg-bg/70 backdrop-blur-xl" : "border-b border-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-page items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" aria-label="Meridian home">
          <Logo />
        </Link>

        <nav
          className="hidden items-center gap-0.5 rounded-full border border-white/[0.06] bg-white/[0.02] p-1 md:flex"
          onPointerLeave={() => setHover(null)}
        >
          {NAV.map((n) => {
            const active = path?.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                onPointerEnter={() => setHover(n.href)}
                className={`relative rounded-full px-3.5 py-1.5 text-sm transition-colors duration-300 ${active ? "text-white" : "text-white/55 hover:text-white"}`}
              >
                {hover === n.href && (
                  <motion.span layoutId="nav-hover" className="absolute inset-0 rounded-full bg-white/[0.06]" transition={{ type: "spring", stiffness: 380, damping: 32 }} />
                )}
                {active && (
                  <motion.span
                    layoutId="nav-active"
                    className="absolute inset-0 rounded-full bg-white/[0.10] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1),0_0_24px_-6px_rgba(94,234,212,0.5)]"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  />
                )}
                <span className="relative">{n.label}</span>
                {n.href === "/stocks" && <span className="relative ml-1.5 rounded-full bg-teal/15 px-1.5 py-px text-[9px] font-semibold uppercase tracking-wider text-teal">24/7</span>}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <span className="chip hidden lg:inline-flex" title="Live Base Sepolia block">
            <span className="live-dot h-1.5 w-1.5 rounded-full bg-good" />
            Base Sepolia
            {block !== undefined && <span className="num text-white/40">#{block.toString()}</span>}
          </span>
          <FaucetButton />
          <ConnectButton />
          <button
            className="grid h-10 w-10 place-items-center rounded-full border border-white/10 md:hidden"
            onClick={() => setMenu((m) => !m)}
            aria-label="Menu"
          >
            <span className="text-lg leading-none">{menu ? "×" : "≡"}</span>
          </button>
        </div>
      </div>
      <AnimatePresence>
        {menu && (
          <motion.nav
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.25 }}
            className="glass-strong mx-4 mb-3 grid gap-1 rounded-2xl p-2 md:hidden"
          >
            {NAV.map((n, i) => (
              <motion.div key={n.href} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}>
                <Link href={n.href} className="block rounded-xl px-4 py-3 text-sm hover:bg-white/5">
                  {n.label}
                </Link>
              </motion.div>
            ))}
            <div className="p-1 sm:hidden">
              <FaucetButton mobile />
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
