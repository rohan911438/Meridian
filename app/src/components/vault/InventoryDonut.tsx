"use client";

import { motion } from "framer-motion";
import type { AssetState } from "@/lib/usePool";
import { TOKENS } from "@/lib/tokens";

/** Current inventory weight per currency (outer ring) vs target weight (inner ring). */
export function InventoryDonut({ assets }: { assets: AssetState[] }) {
  const size = 220;
  const c = size / 2;
  const ring = (r: number, key: "weightBps" | "targetWeightBps", width: number, opacity: number) => {
    const circ = 2 * Math.PI * r;
    let offset = 0;
    return assets.map((a, i) => {
      const frac = a[key] / 10_000;
      const len = frac * circ;
      const el = (
        <motion.circle
          key={`${key}-${a.key}`}
          cx={c}
          cy={c}
          r={r}
          fill="none"
          stroke={TOKENS[a.key].hex}
          strokeOpacity={opacity}
          strokeWidth={width}
          strokeDasharray={`${Math.max(0, len - 3)} ${circ}`}
          strokeDashoffset={-offset}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1, delay: i * 0.1 }}
          transform={`rotate(-90 ${c} ${c})`}
          strokeLinecap="round"
        />
      );
      offset += len;
      return el;
    });
  };
  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
        <circle cx={c} cy={c} r={92} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth={16} />
        {ring(92, "weightBps", 16, 1)}
        {ring(70, "targetWeightBps", 4, 0.35)}
        <text x={c} y={c - 4} textAnchor="middle" className="fill-white text-[13px] font-medium">
          Inventory
        </text>
        <text x={c} y={c + 14} textAnchor="middle" className="fill-white/40 text-[10px]">
          outer: now · inner: target
        </text>
      </svg>
      <div className="w-full space-y-3">
        {assets.map((a) => {
          const drift = (a.weightBps - a.targetWeightBps) / 100;
          return (
            <div key={a.key} className="flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: TOKENS[a.key].hex }} />
                {TOKENS[a.key].code}
              </span>
              <span className="num text-white/70">
                {(a.weightBps / 100).toFixed(1)}% <span className="text-white/35">/ {(a.targetWeightBps / 100).toFixed(0)}%</span>
                <span className={`ml-2 text-xs ${Math.abs(drift) < 3 ? "text-white/35" : drift < 0 ? "text-warn" : "text-blue"}`}>
                  {drift >= 0 ? "+" : ""}
                  {drift.toFixed(1)}
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
