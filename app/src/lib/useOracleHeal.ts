"use client";

import { useEffect, useState } from "react";

const HEAL_ERRORS = new Set(["StalePrice", "NavUnavailable"]);
let lastHeal = 0;
let inflight: Promise<boolean> | null = null;

/** Ask the server keeper to refresh the oracle. Shared across components, at most once every 45 s. */
export function requestHeal(): Promise<boolean> {
  if (inflight) return inflight;
  if (Date.now() - lastHeal < 45_000) return Promise.resolve(false);
  lastHeal = Date.now();
  inflight = fetch("/api/keeper", { method: "POST" })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => (inflight = null));
  return inflight;
}

/**
 * When a read reverts because the oracle is stale, trigger the server keeper and refetch.
 * Returns `healing` so the UI can say "refreshing prices…" instead of showing a scary error.
 */
export function useOracleHeal(errorName: string | undefined, refetch: () => unknown) {
  const [healing, setHealing] = useState(false);
  const stale = !!errorName && HEAL_ERRORS.has(errorName);
  useEffect(() => {
    if (!stale) return;
    let alive = true;
    setHealing(true);
    requestHeal().then(async (ok) => {
      if (ok) await refetch();
      if (alive) setHealing(false);
    });
    return () => {
      alive = false;
    };
  }, [stale, refetch]);
  return healing && stale;
}
