"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef } from "react";
import type { ExecState } from "@/lib/useExecute";
import { txUrl } from "@/lib/tokens";
import { shortHash } from "@/lib/format";

export function TxToast({
  state,
  onClose,
  successText,
  pendingText,
}: {
  state: ExecState;
  onClose: () => void;
  successText?: string;
  pendingText?: string;
}) {
  // Latest onClose in a ref, so parent re-renders don't restart the auto-dismiss timer.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (state.status === "success" || state.status === "error") {
      const t = setTimeout(() => close.current(), state.status === "success" ? 9000 : 12000);
      return () => clearTimeout(t);
    }
  }, [state.status]);

  return (
    <AnimatePresence>
      {state.status !== "idle" && (
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ type: "spring", stiffness: 380, damping: 30 }}
          className="glass-strong fixed bottom-5 right-5 z-[70] w-[min(92vw,380px)] rounded-2xl p-4 shadow-2xl"
          role="status"
        >
          <div className="flex items-start gap-3">
            <span
              className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
                state.status === "pending" ? "animate-pulse bg-blue" : state.status === "success" ? "bg-good" : "bg-bad"
              }`}
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">
                {state.status === "pending" && `${state.label}: ${pendingText ?? "confirm in your wallet…"}`}
                {state.status === "success" && `${state.label}: done`}
                {state.status === "error" && `${state.label}: didn't go through`}
              </div>
              {state.status === "success" && (
                <div className="mt-1 text-xs text-white/60">
                  {successText}
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {state.hashes.slice(-3).map((h) => (
                      <a key={h} href={txUrl(h)} target="_blank" rel="noreferrer" className="num text-teal hover:underline">
                        {shortHash(h)} ↗
                      </a>
                    ))}
                  </div>
                </div>
              )}
              {state.status === "error" && <div className="mt-1 text-xs text-white/60">{state.message}</div>}
            </div>
            {state.status !== "pending" && (
              <button onClick={onClose} className="text-white/40 hover:text-white" aria-label="Dismiss">
                ×
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
