import type { Metadata } from "next";
import { StocksClient } from "./StocksClient";

export const metadata: Metadata = {
  title: "Stock Desk · Meridian",
  description:
    "Tokenized US stocks, quoted 24/7 with an on-chain NYSE calendar and an honest gap-risk spread for the hours the market is dark.",
};

export default function StocksPage() {
  return <StocksClient />;
}
