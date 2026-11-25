import Link from "next/link";
import { LogoMark } from "./Logo";
import { ADDR, addrUrl } from "@/lib/tokens";

const REPO = "https://github.com/rohan911438/Meridian";

export function Footer() {
  return (
    <footer className="relative mt-32 overflow-hidden border-t border-white/[0.06]">
      <div className="pointer-events-none absolute inset-x-0 -top-40 h-80 bg-[radial-gradient(60%_60%_at_50%_100%,rgba(94,234,212,0.10),transparent)]" />
      <div className="mx-auto max-w-page px-4 pb-10 pt-20 sm:px-6">
        <div className="grid gap-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <LogoMark size={36} />
            <p className="mt-5 max-w-xs font-serif text-2xl leading-snug text-white/90">
              Money should move like messages do. <span className="italic text-white/50">Everywhere, instantly, fairly.</span>
            </p>
          </div>
          <FooterCol
            title="Product"
            links={[
              ["Send money", "/send"],
              ["Earn yield", "/vault"],
              ["Markets", "/markets"],
              ["Stake $MRD", "/stake"],
            ]}
          />
          <FooterCol
            title="Proof"
            links={[
              ["Testnet transactions", "/proof"],
              ["Pool contract", addrUrl(ADDR.pool)],
              ["Verified source", `https://repo.sourcify.dev/84532/${ADDR.pool}`],
            ]}
          />
          <FooterCol
            title="Build"
            links={[
              ["GitHub", REPO],
              ["Docs", `${REPO}/tree/main/docs`],
              ["Architecture", `${REPO}/blob/main/docs/04-architecture.md`],
            ]}
          />
        </div>

        <div className="mt-20 select-none overflow-hidden">
          <div className="text-gradient font-serif text-[22vw] leading-[0.8] tracking-tightest opacity-[0.16] md:text-[16vw]">
            Meridian
          </div>
        </div>

        <div className="mt-8 flex flex-col justify-between gap-3 border-t border-white/[0.06] pt-6 text-xs text-white/40 sm:flex-row">
          <span>Built on Base · Testnet demo. Test tokens have no value.</span>
          <span>© {new Date().getFullYear()} Meridian · Not financial advice.</span>
        </div>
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
            {href.startsWith("/") ? (
              <Link href={href} className="text-sm text-white/65 transition hover:text-white">
                {label}
              </Link>
            ) : (
              <a href={href} target="_blank" rel="noreferrer" className="text-sm text-white/65 transition hover:text-white">
                {label} <span className="text-white/30">↗</span>
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
