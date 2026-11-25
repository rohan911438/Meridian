import Link from "next/link";

export default function NotFound() {
  return (
    <div className="relative mx-auto flex min-h-[70svh] max-w-page flex-col items-center justify-center px-4 text-center">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(40%_40%_at_50%_45%,rgba(94,234,212,0.10),transparent)]" />
      <div className="label">404 · off the map</div>
      <h1 className="mt-5 font-serif text-[clamp(3rem,9vw,7rem)] leading-none">
        Lost in <em className="text-gradient">transit.</em>
      </h1>
      <p className="mt-6 max-w-md text-lg text-white/55">
        This page doesn&apos;t exist. Your money, on the other hand, always knows where it&apos;s going.
      </p>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <Link href="/" className="btn-primary">
          Back home
        </Link>
        <Link href="/send" className="btn-ghost">
          Send money
        </Link>
      </div>
    </div>
  );
}
