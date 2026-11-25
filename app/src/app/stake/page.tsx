import type { Metadata } from "next";
import { StakeClient } from "./StakeClient";

export const metadata: Metadata = {
  title: "Stake · Meridian",
  description: "Stake $MRD to backstop Base's FX desk and earn a share of every spread, paid in real currencies.",
};

export default function StakePage() {
  return <StakeClient />;
}
