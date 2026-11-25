import type { Metadata } from "next";
import { VaultClient } from "./VaultClient";

export const metadata: Metadata = {
  title: "Earn · Meridian",
  description: "Deposit USDC, own a slice of Base's FX desk, and earn real yield from every swap.",
};

export default function VaultPage() {
  return <VaultClient />;
}
