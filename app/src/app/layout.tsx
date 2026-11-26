import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import { headers } from "next/headers";
import { cookieToInitialState } from "wagmi";
import { wagmiConfig } from "@/lib/wagmi";
import { Providers } from "@/components/Providers";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Ambient } from "@/components/fx/Ambient";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const serif = Instrument_Serif({ variable: "--font-serif", subsets: ["latin"], weight: "400", style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "Meridian · Markets close. Meridian doesn't.",
  description:
    "The user-owned market maker for real-world assets on Base: FX and tokenized stocks, quoted 24/7 at oracle prices with an on-chain NYSE calendar and an honest spread.",
  openGraph: {
    title: "Meridian · Markets close. Meridian doesn't.",
    description: "FX and tokenized stocks on Base, quoted around the clock. Owned by the people who supply the liquidity.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#05060A",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const initialState = cookieToInitialState(wagmiConfig, (await headers()).get("cookie"));
  return (
    <html lang="en" className="dark">
      <body className={`${geist.variable} ${geistMono.variable} ${serif.variable} grain min-h-screen font-sans`}>
        <Ambient />
        <Providers initialState={initialState}>
          <Header />
          <main className="relative">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
