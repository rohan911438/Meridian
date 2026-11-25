import type { Metadata } from "next";
import { DEMO_RUN, DEPLOYMENT } from "@/lib/generated";
import { addrUrl, txUrl } from "@/lib/tokens";
import { shortAddr, shortHash } from "@/lib/format";
import { Reveal } from "@/components/ui/Reveal";

export const metadata: Metadata = {
  title: "Proof · Meridian",
  description: "Every Meridian contract and demo transaction on Base Sepolia, verified and linked.",
};

const CONTRACTS: [keyof typeof DEPLOYMENT, string, string][] = [
  ["MeridianPool", "MeridianPool", "Oracle-priced swaps + ERC-4626 LP vault"],
  ["ManualOracleAdapter", "Oracle adapter", "Keeper-pushed FX prices, market hours, pegs"],
  ["RiskConfig", "Risk config", "Spreads, caps, weights, guardian pause"],
  ["Backstop", "Backstop", "$MRD staking, fee rewards, capped loss cover"],
  ["MRD", "MRD-test", "Backstop token (testnet)"],
  ["mUSDC", "mUSDC", "Test USD stablecoin"],
  ["mEURC", "mEURC", "Test euro stablecoin"],
  ["mMXN", "mMXN", "Test peso stablecoin"],
  ["mBRL", "mBRL", "Test real stablecoin"],
];

export default function ProofPage() {
  const steps = DEMO_RUN?.steps ?? [];
  return (
    <div className="mx-auto max-w-page px-4 py-12 sm:px-6 lg:py-20">
      <Reveal>
        <div className="label">Proof · Base Sepolia</div>
        <h1 className="mt-4 max-w-3xl text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1] tracking-tightest">
          Don&apos;t trust the pitch. <br />
          <em className="font-serif font-normal italic text-gradient">Read the chain.</em>
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/55">
          Nine contracts, all source-verified. Below is a recorded run of the whole product: prices pushed, liquidity
          added, money sent, a market closing, and a swap the pool refused to fill.
        </p>
      </Reveal>

      <section className="mt-14">
        <div className="label">Contracts</div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CONTRACTS.map(([k, name, desc]) => {
            const a = DEPLOYMENT[k] as string;
            return (
              <div key={k} className="glass group rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{name}</span>
                  <span className="chip !py-0.5 text-[11px]">
                    <span className="h-1.5 w-1.5 rounded-full bg-good" /> verified
                  </span>
                </div>
                <p className="mt-1 text-sm text-white/50">{desc}</p>
                <div className="mt-4 flex gap-3 text-xs">
                  <a href={addrUrl(a)} target="_blank" rel="noreferrer" className="num text-white/60 hover:text-teal">
                    {shortAddr(a)} · BaseScan ↗
                  </a>
                  <a
                    href={`https://repo.sourcify.dev/contracts/full_match/84532/${a}/`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-white/40 hover:text-teal"
                  >
                    Sourcify ↗
                  </a>
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-white/35">
          Deployed at block {DEPLOYMENT.deployBlock.toLocaleString("en-US")} by{" "}
          <a className="num hover:text-white" href={addrUrl(DEPLOYMENT.deployer)} target="_blank" rel="noreferrer">
            {shortAddr(DEPLOYMENT.deployer)}
          </a>
          .
        </p>
      </section>

      <section className="mt-16">
        <div className="label">Recorded demo run</div>
        <ol className="relative mt-6 space-y-3 border-l border-white/10 pl-6">
          {steps.map((s, i) => {
            const ok = s.status.startsWith("success");
            return (
              <li key={i} className="relative">
                <span className={`absolute -left-[31px] top-5 h-2.5 w-2.5 rounded-full ring-4 ring-bg ${ok ? "bg-good" : "bg-bad"}`} />
                <div className="glass rounded-2xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">
                      <span className="num mr-2 text-xs text-white/35">{String(i + 1).padStart(2, "0")}</span>
                      {s.label}
                    </span>
                    {s.hash && (
                      <a href={txUrl(s.hash)} target="_blank" rel="noreferrer" className="num text-xs text-white/45 hover:text-teal">
                        {shortHash(s.hash)} ↗
                      </a>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-white/55">{s.details}</p>
                  {s.result && (
                    <p className={`mt-2 text-sm ${ok ? "text-teal" : "text-bad"}`}>
                      {ok ? "→ " : "⨯ "}
                      {s.result}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
