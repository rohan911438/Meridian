"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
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

        <nav className="hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`rounded-full px-3.5 py-1.5 text-sm transition ${
                path?.startsWith(n.href) ? "bg-white/[0.08] text-white" : "text-white/60 hover:text-white"
              }`}
            >
              {n.label}
            </Link>
          ))}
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
      {menu && (
        <nav className="glass-strong mx-4 mb-3 grid gap-1 rounded-2xl p-2 md:hidden">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-xl px-4 py-3 text-sm hover:bg-white/5">
              {n.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
