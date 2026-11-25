"use client";

import { useQuery } from "@tanstack/react-query";
import type { computeStats } from "./server/chain";

export type Stats = Awaited<ReturnType<typeof computeStats>>;

/** Protocol stats from the event indexer (/api/stats). */
export function useStats() {
  return useQuery<Stats>({
    queryKey: ["stats"],
    refetchInterval: 30_000,
    queryFn: async () => {
      const r = await fetch("/api/stats");
      if (!r.ok) throw new Error("stats unavailable");
      return r.json();
    },
  });
}
