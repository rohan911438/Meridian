import type { Metadata } from "next";
import { SendClient } from "./SendClient";

export const metadata: Metadata = {
  title: "Send money · Meridian",
  description: "Send dollars as pesos, euros or reais at real oracle rates, with an honest spread you can inspect.",
};

export default function SendPage() {
  return <SendClient />;
}
