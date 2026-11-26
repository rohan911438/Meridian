import Link from "next/link";
import { GlobeHero } from "@/components/landing/GlobeHero";
import { LiveQuoteCard } from "@/components/landing/LiveQuoteCard";
import { LiveStats } from "@/components/landing/LiveStats";
import { SpreadAnatomy } from "@/components/landing/SpreadAnatomy";
import { Comparison } from "@/components/landing/Comparison";
import { ProofList } from "@/components/landing/ProofList";
import { StockMoment } from "@/components/landing/StockMoment";
import { Reveal } from "@/components/ui/Reveal";
import { Magnetic, RotatingWord, SplitText } from "@/components/fx/Kinetic";

export default function Home() {
  return (
    <>
      <Hero />
      <LiveStats />
      <StockMoment />
      <Problem />
      <HowItWorks />
      <section className="mx-auto max-w-page px-4 py-24 sm:px-6">
        <SectionHead
          eyebrow="Honest pricing"
          title={
            <>
              A spread you can <em className="font-serif italic text-white/60">read.</em>
            </>
          }
          body="Banks hide their margin inside the exchange rate. Meridian shows every basis point and why it's there. When markets close, it says so."
        />
        <Reveal className="mt-12">
          <SpreadAnatomy />
        </Reveal>
      </section>
      <section className="mx-auto max-w-page px-4 py-24 sm:px-6">
        <SectionHead
          eyebrow="The difference"
          title={
            <>
              Same $200. <em className="font-serif italic text-white/60">Very different journeys.</em>
            </>
          }
        />
        <Reveal className="mt-12">
          <Comparison />
        </Reveal>
      </section>
      <Owners />
      <section className="mx-auto max-w-page px-4 py-24 sm:px-6">
        <div className="grid gap-12 md:grid-cols-[1fr_1.3fr] md:items-start">
          <SectionHead
            eyebrow="Don't trust. Verify."
            title={
              <>
                Live onchain, <em className="font-serif italic text-white/60">today.</em>
              </>
            }
            body="Every claim on this page is a transaction you can open on BaseScan. Eighteen contracts, all verified, including a stock bought on Thanksgiving and every swap the pool refused to fill."
          />
          <Reveal>
            <ProofList />
          </Reveal>
        </div>
      </section>
      <FinalCta />
    </>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_60%_at_70%_30%,rgba(96,165,250,0.12),transparent_60%),radial-gradient(50%_50%_at_20%_80%,rgba(94,234,212,0.08),transparent_60%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(70%_60%_at_50%_40%,black,transparent)]" />
      <div className="relative mx-auto grid min-h-[calc(100svh-4rem)] max-w-page items-center gap-8 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-[1.05fr_1fr]">
        <div className="relative z-10">
          <Reveal>
            <Link href="/proof" className="chip transition hover:border-white/25">
              <span className="live-dot h-1.5 w-1.5 rounded-full bg-good" />
              Live on Base Sepolia · 18 verified contracts
              <span className="text-white/40">→</span>
            </Link>
          </Reveal>
          <h1 className="mt-7 text-[clamp(2.75rem,7vw,5.5rem)] font-semibold leading-[0.95] tracking-tightest">
            <SplitText text="Markets close." delay={0.1} stagger={0.09} />
            <br />
            <SplitText text="Meridian doesn't." delay={0.35} stagger={0.09} wordClassName="font-serif font-normal italic text-shimmer pr-[0.06em]" />
          </h1>
          <Reveal delay={0.6}>
            <div className="mt-6 flex items-center gap-3 text-xl text-white/80 sm:text-2xl">
              <span className="h-px w-10 bg-gradient-to-r from-transparent to-teal" />
              <span>
                Buy tokenized Tesla{" "}
                <RotatingWord
                  className="font-serif italic text-teal"
                  words={["on a Sunday.", "on Thanksgiving.", "at 3 a.m.", "mid-earnings.", "right now."]}
                />
              </span>
            </div>
          </Reveal>
          <Reveal delay={0.7}>
            <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-white/60">
              The user-owned market maker for real-world assets on Base. Swap dollars into pesos and euros, or buy tokenized
              Tesla on a Sunday, at real oracle prices with a spread that tells you exactly how long the market has been dark.
              The profit goes to the people supplying the liquidity, not to a bank.
            </p>
          </Reveal>
          <Reveal delay={0.8} className="mt-9 flex flex-wrap items-center gap-3">
            <Magnetic>
              <Link href="/stocks" className="btn-primary group !px-6 !py-3 text-[15px]">
                Trade stocks 24/7 <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
              </Link>
            </Magnetic>
            <Magnetic>
              <Link href="/send" className="btn-ghost !px-6 !py-3 text-[15px]">
                Send money
              </Link>
            </Magnetic>
          </Reveal>
          <Reveal delay={0.9} className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/45">
            <span>✦ NYSE calendar on-chain</span>
            <span>✦ Cents, not percent</span>
            <span>✦ No seed phrase. Sign in with a passkey.</span>
          </Reveal>
        </div>

        <div className="relative h-[420px] sm:h-[520px] lg:h-[640px]">
          <div className="absolute inset-0 -z-0 rounded-full bg-[radial-gradient(closest-side,rgba(94,234,212,0.18),transparent)] blur-2xl" />
          <GlobeHero />
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 sm:bottom-10 sm:left-auto sm:right-2 sm:translate-x-0">
            <LiveQuoteCard />
          </div>
        </div>
      </div>
    </section>
  );
}

function SectionHead({ eyebrow, title, body }: { eyebrow: string; title: React.ReactNode; body?: string }) {
  return (
    <Reveal className="max-w-2xl">
      <div className="label">{eyebrow}</div>
      <h2 className="mt-4 text-[clamp(2rem,4.5vw,3.5rem)] font-semibold leading-[1.02] tracking-tightest">{title}</h2>
      {body && <p className="mt-5 text-lg leading-relaxed text-white/55">{body}</p>}
    </Reveal>
  );
}

function Problem() {
  const cards = [
    {
      stat: "7.7×",
      title: "Demand is outrunning liquidity",
      body: "Base's main EUR/USD pool traded $8.3M in a day on just $1.08M of liquidity. People want to swap far more than the market can hold.",
      src: ["Liquidity Guide", "https://liquidityguide.com/blog/usdc-eurc-cross-border-stable-liquidity/"],
    },
    {
      stat: "$2B",
      title: "Local-currency money is arriving",
      body: "Non-USD stablecoins hit $2B in supply, up 43% this year. Base's own leadership calls them part of the coming tokenization supercycle.",
      src: ["Arkham Research", "https://info.arkm.com/research/non-usd-stablecoins-reach-2b-circulating-supply"],
    },
    {
      stat: "0",
      title: "Deep FX venues on Base",
      body: "Peso markets on Base are still thin, and the leading onchain FX venue launched on Polygon. The chain built for global payments has no FX desk.",
      src: ["Stablecoins Are Eating the World", "https://stablecoinsareeatingtheworld.com/local-currency-stablecoins"],
    },
  ];
  return (
    <section className="mx-auto max-w-page px-4 py-28 sm:px-6">
      <SectionHead
        eyebrow="The problem"
        title={
          <>
            Money moves at internet speed. <em className="font-serif italic text-white/60">Until it changes currency.</em>
          </>
        }
        body="Stablecoins made sending dollars instant and nearly free. The last hop, turning dollars into the currency people actually spend, is still where the cost hides."
      />
      <div className="mt-14 grid gap-4 md:grid-cols-3">
        {cards.map((c, i) => (
          <Reveal key={c.title} delay={i * 0.08} className="glass group h-full rounded-3xl p-7 transition duration-500 hover:-translate-y-1 hover:border-white/15">
            <div className="text-shimmer font-serif text-6xl leading-none transition-transform duration-500 group-hover:scale-105 origin-left">{c.stat}</div>
            <div className="mt-6 text-lg font-medium">{c.title}</div>
            <p className="mt-2 text-[15px] leading-relaxed text-white/55">{c.body}</p>
            <a href={c.src[1]} target="_blank" rel="noreferrer" className="mt-5 inline-block text-xs text-white/35 hover:text-white/70">
              Source: {c.src[0]} ↗
            </a>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    {
      n: "01",
      title: "A real rate, every time",
      body: "Prices come from FX oracles, not from a thin pool that a single trade can push around. You trade at the real market rate.",
    },
    {
      n: "02",
      title: "A spread that tells the truth",
      body: "Five transparent components. Wider when markets are closed or data is uncertain. Past hard limits, the contract simply refuses to fill.",
    },
    {
      n: "03",
      title: "A desk owned by its users",
      body: "Anyone can deposit USDC and become the market maker. Every spread paid raises the vault's value. Real yield from real trades.",
    },
  ];
  return (
    <section className="relative border-y border-white/[0.06] bg-gradient-to-b from-white/[0.02] to-transparent">
      <div className="mx-auto max-w-page px-4 py-28 sm:px-6">
        <SectionHead
          eyebrow="How it works"
          title={
            <>
              Solana proved oracle-priced markets. Hyperliquid proved users can own them.{" "}
              <em className="font-serif italic text-white/60">Meridian brings both to Base.</em>
            </>
          }
        />
        <div className="mt-16 grid gap-10 md:grid-cols-3">
          {steps.map((s, i) => (
            <Reveal key={s.n} delay={i * 0.1} className="relative">
              <div className="num font-mono text-sm text-teal">{s.n}</div>
              <div className="mt-4 h-px w-full bg-gradient-to-r from-teal/60 via-white/10 to-transparent" />
              <h3 className="mt-6 text-xl font-medium">{s.title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-white/55">{s.body}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function Owners() {
  const people = [
    { who: "The sender", line: "Sends $200 home on Friday night and pays cents, not $12.", emoji: "↗" },
    { who: "The trader", line: "Buys Tesla on a Sunday and sees exactly what the weekend costs, to the basis point.", emoji: "◐" },
    { who: "The saver", line: "Deposits USDC and earns from every swap the world makes.", emoji: "◎" },
    { who: "The builder", line: "Plugs one contract into a wallet, app or payroll tool and gets the best FX on Base.", emoji: "⌘" },
  ];
  return (
    <section className="mx-auto max-w-page px-4 py-24 sm:px-6">
      <SectionHead
        eyebrow="Who it's for"
        title={
          <>
            Not a bank. <em className="font-serif italic text-white/60">A commons.</em>
          </>
        }
        body="The profit from changing money has always gone to whoever owned the desk. On Meridian, the desk belongs to whoever shows up."
      />
      <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {people.map((p, i) => (
          <Reveal key={p.who} delay={i * 0.06} className="glass group h-full rounded-3xl p-6 transition duration-500 hover:-translate-y-1">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/[0.06] text-teal transition duration-500 group-hover:rotate-[20deg] group-hover:scale-110 group-hover:bg-teal/15">{p.emoji}</div>
            <div className="mt-6 font-medium">{p.who}</div>
            <p className="mt-2 text-sm leading-relaxed text-white/55">{p.line}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="relative mx-auto max-w-page px-4 py-24 sm:px-6">
      <Reveal className="glass-strong beam relative overflow-hidden rounded-[2.5rem] px-6 py-20 text-center md:px-16">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,rgba(94,234,212,0.16),transparent)]" />
        <div className="relative">
          <div className="label">The meridian is where every day begins</div>
          <h2 className="mx-auto mt-6 max-w-3xl font-serif text-[clamp(2.5rem,6vw,4.75rem)] leading-[1.02]">
            <SplitText text="Money should move like messages do." stagger={0.07} />
          </h2>
          <p className="mx-auto mt-6 max-w-xl text-lg text-white/55">
            Instantly. Everywhere. At any hour. Try it on testnet in under a minute, with no seed phrase and no gas.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Magnetic>
              <Link href="/stocks" className="btn-primary !px-7 !py-3.5 text-[15px]">
                Buy a stock on a Sunday →
              </Link>
            </Magnetic>
            <Magnetic>
              <Link href="/vault" className="btn-ghost !px-7 !py-3.5 text-[15px]">
                Become the market maker
              </Link>
            </Magnetic>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
