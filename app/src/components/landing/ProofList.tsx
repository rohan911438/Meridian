import Link from "next/link";
import { DEMO_RUN } from "@/lib/generated";
import { txUrl } from "@/lib/tokens";
import { shortHash } from "@/lib/format";

export function ProofList({ limit = 5 }: { limit?: number }) {
  const steps = (DEMO_RUN?.steps ?? []).filter((s) => s.hash && /Send|Swap|rejected|deposit|Stake/i.test(s.label)).slice(0, limit);
  return (
    <div className="divide-y divide-white/[0.05] overflow-hidden rounded-3xl border border-white/[0.08]">
      {steps.map((s) => {
        const ok = s.status.startsWith("success");
        return (
          <a
            key={s.hash}
            href={txUrl(s.hash!)}
            target="_blank"
            rel="noreferrer"
            className="group grid grid-cols-[auto_1fr_auto] items-center gap-4 px-5 py-4 transition hover:bg-white/[0.03]"
          >
            <span className={`grid h-8 w-8 place-items-center rounded-full text-sm ${ok ? "bg-good/15 text-good" : "bg-bad/15 text-bad"}`}>
              {ok ? "✓" : "⨯"}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{s.label}</span>
              <span className="block truncate text-xs text-white/45">{s.result || s.details}</span>
            </span>
            <span className="num text-xs text-white/40 transition group-hover:text-teal">{shortHash(s.hash!)} ↗</span>
          </a>
        );
      })}
      <Link href="/proof" className="block px-5 py-4 text-center text-sm text-white/60 transition hover:bg-white/[0.03] hover:text-white">
        See every transaction and verified contract →
      </Link>
    </div>
  );
}
