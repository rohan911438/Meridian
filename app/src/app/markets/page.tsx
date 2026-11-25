import type { Metadata } from "next";
import { MarketsClient } from "./MarketsClient";

export const metadata: Metadata = {
  title: "Markets · Meridian",
  description: "Live oracle prices, freshness, market hours and the exact spread for every currency on Meridian.",
};

export default function MarketsPage() {
  return <MarketsClient />;
}
