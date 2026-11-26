import type { Metadata } from "next";
import { DEMO_RUN, DEPLOYMENT, STOCK_DEMO, STOCK_DEPLOYMENT } from "@/lib/generated";
import { addrUrl, txUrl } from "@/lib/tokens";
import { shortAddr, shortHash } from "@/lib/format";
import { Reveal } from "@/components/ui/Reveal";
import { SplitText } from "@/components/fx/Kinetic";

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

const STOCK_CONTRACTS: [keyof typeof STOCK_DEPLOYMENT, string, string][] = [
  ["EquitySessionOracle", "EquitySessionOracle", "NYSE calendar on-chain + gap-risk pricing"],
  ["StockPool", "Stock Desk vault", "Same MeridianPool contract, separate vault"],
  ["StockRiskConfig", "Stock risk config", "Wider confidence limit, $1k off-hours cap"],
  ["mAAPL", "mAAPL", "Mirror of Coinbase AAPLc"],
  ["mNVDA", "mNVDA", "Mirror of Coinbase NVDAc"],
  ["mTSLA", "mTSLA", "Mirror of Coinbase TSLAc"],
  ["mGOOGL", "mGOOGL", "Mirror of Coinbase GOOGLc"],
  ["mMSFT", "mMSFT", "Mirror of Coinbase MSFTc"],
  ["mAMZN", "mAMZN", "Mirror of Coinbase AMZNc"],
];

type Step = { label: string; details?: string; hash?: string; status: string; result?: string };

function ContractCard({ a, name, desc }: { a: string; name: string; desc: string }) {
  return (
    <div className="glass group rounded-2xl p-5">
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
        <a href={`https://repo.sourcify.dev/contracts/full_match/84532/${a}/`} target="_blank" rel="noreferrer" className="text-white/40 hover:text-teal">
          Sourcify ↗
        </a>
      </div>
    </div>
  );
}

function Steps({ steps }: { steps: readonly Step[] }) {
  return (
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
                  <p className={`mt-2 break-words text-sm ${ok ? "text-teal" : "text-bad"}`}>
                    {ok ? "→ " : "⨯ "}
                    {s.result}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
  );
}

export default function ProofPage() {
  const steps = DEMO_RUN?.steps ?? [];
  return (
    <div className="mx-auto max-w-page px-4 py-12 sm:px-6 lg:py-20">
      <Reveal>
        <div className="label">Proof · Base Sepolia</div>
        <h1 className="mt-4 max-w-3xl text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1] tracking-tightest">
          <SplitText text="Don't trust the pitch." />
          <br />
          <SplitText text="Read the chain." delay={0.25} wordClassName="font-serif font-normal italic text-shimmer pr-[0.06em]" />
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/55">
          Eighteen contracts, all source-verified. Below are recorded runs of both desks: prices pushed, money sent, markets
          closing, a stock bought on a holiday, and every swap the pool refused to fill.
        </p>
      </Reveal>

      <section className="mt-14">
        <div className="label">Contracts</div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CONTRACTS.map(([k, name, desc]) => (
            <ContractCard key={k} a={DEPLOYMENT[k] as string} name={name} desc={desc} />
          ))}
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
        <Steps steps={steps as readonly Step[]} />
      </section>

      <section className="mt-16">
        <div className="label">Stock Desk contracts</div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {STOCK_CONTRACTS.map(([k, name, desc]) => (
            <ContractCard key={k} a={STOCK_DEPLOYMENT[k] as string} name={name} desc={desc} />
          ))}
        </div>
      </section>

      {STOCK_DEMO && (
        <section className="mt-16">
          <div className="label">Stock Desk run · Thanksgiving, NYSE closed</div>
          <p className="mt-3 max-w-2xl text-sm text-white/50">
            Recorded while the US market was shut for the holiday. The contract worked that out from its own calendar,
            priced the gap, enforced the off-hours size cap, priced an earnings window and refused to settle a frozen stock.
          </p>
          <Steps steps={STOCK_DEMO.steps as readonly Step[]} />
        </section>
      )}
    </div>
  );
}
