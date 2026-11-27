"use client";

import { useInView } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { CountUp } from "@/components/fx/Kinetic";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** 0 = dark, 1 = half-open (9:30 hour), 2 = regular session. Hours are New York time. */
function cell(day: number, hour: number) {
  if (day > 4) return 0;
  if (hour === 9) return 1;
  if (hour >= 10 && hour < 16) return 2;
  return 0;
}

function nyNow() {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", hour12: false }).formatToParts(new Date());
  const wd = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  return { day: DAYS.indexOf(wd), hour: h };
}

/**
 * The whole trading week as 168 cells. Teal is when Wall Street prices stocks;
 * everything else is the dark the market can't see, which Meridian quotes anyway.
 */
export function WeekStrip() {
  const [now, setNow] = useState<{ day: number; hour: number } | null>(null);
  useEffect(() => {
    setNow(nyNow());
    const id = setInterval(() => setNow(nyNow()), 60_000);
    return () => clearInterval(id);
  }, []);
  // One observer for the whole grid (was 168 motion components, each with its own IntersectionObserver).
  const gridRef = useRef<HTMLDivElement>(null);
  const inView = useInView(gridRef, { once: true, margin: "-40px" });
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!inView) return;
    const t = setTimeout(() => setSettled(true), 1200); // drop stagger delays so hover feels instant
    return () => clearTimeout(t);
  }, [inView]);

  return (
    <div className="glass rounded-3xl p-5 sm:p-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="label">A typical trading week · New York time</div>
          <div className="mt-2 text-sm text-white/50">Each square is an hour. Hover to read it.</div>
        </div>
        <div className="flex gap-6 text-sm">
          <div>
            <div className="num text-2xl font-semibold text-teal">
              <CountUp value="32.5 h" />
            </div>
            <div className="text-white/45">Wall Street open</div>
          </div>
          <div>
            <div className="num text-2xl font-semibold text-warn">
              <CountUp value="135.5 h" />
            </div>
            <div className="text-white/45">dark, priced by Meridian</div>
          </div>
        </div>
      </div>

      <div className="mt-6 overflow-x-auto pb-1">
        <div className="min-w-[560px]">
          <div className="ml-10 grid grid-cols-[repeat(24,minmax(0,1fr))] gap-[3px] text-[9px] text-white/30">
            {Array.from({ length: 24 }, (_, h) => (
              <div key={h} className="text-center">
                {h % 6 === 0 ? `${h}:00` : ""}
              </div>
            ))}
          </div>
          <div ref={gridRef} className="mt-1.5 grid gap-[3px]">
            {DAYS.map((d, di) => (
              <div key={d} className="flex items-center gap-2">
                <div className={`w-8 text-[11px] ${di > 4 ? "text-warn/70" : "text-white/45"}`}>{d}</div>
                <div className="grid flex-1 grid-cols-[repeat(24,minmax(0,1fr))] gap-[3px]">
                  {Array.from({ length: 24 }, (_, h) => {
                    const c = cell(di, h);
                    const isNow = now?.day === di && now?.hour === h;
                    const bg =
                      c === 2
                        ? "bg-teal/80 shadow-[0_0_12px_-2px_rgba(94,234,212,0.7)]"
                        : c === 1
                          ? "bg-[linear-gradient(90deg,rgba(251,191,36,0.16)_50%,rgba(94,234,212,0.8)_50%)]"
                          : "bg-warn/[0.13]";
                    return (
                      <div
                        key={h}
                        title={`${d} ${h}:00 ET · ${c === 2 ? "Regular session" : c === 1 ? "Opens 9:30" : "Market dark, gap risk accruing"}`}
                        style={settled ? undefined : { transitionDelay: `${di * 60 + h * 12}ms`, transitionDuration: "400ms" }}
                        className={`relative h-3.5 rounded-[3px] sm:h-[18px] transition-[opacity,transform] duration-200 ease-[cubic-bezier(.22,1,.36,1)] hover:z-10 hover:scale-150 ${inView ? "scale-100 opacity-100" : "scale-[0.3] opacity-0"} ${bg}`}
                      >
                        {isNow && (
                          <>
                            <span className="absolute -inset-[3px] animate-ping rounded-[4px] border border-white/70" />
                            <span className="absolute -inset-[2px] rounded-[4px] border-2 border-white" />
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-white/45">
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-teal/80" /> Regular session, 9:30 to 16:00
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-warn/30" /> Dark: priced with √t gap risk
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-[3px] border-2 border-white" /> You are here
        </span>
      </div>
    </div>
  );
}
