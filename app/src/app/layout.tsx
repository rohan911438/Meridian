import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import { headers } from "next/headers";
import { cookieToInitialState } from "wagmi";
import { wagmiConfig } from "@/lib/wagmi";
import { Providers } from "@/components/Providers";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const serif = Instrument_Serif({ variable: "--font-serif", subsets: ["latin"], weight: "400", style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "Meridian · The FX desk of Base",
  description:
    "Swap between the world's currencies at oracle-backed rates. The spread goes to the people who supply the liquidity. Built on Base.",
  openGraph: {
    title: "Meridian · The FX desk of Base",
    description: "Every currency on Base, one tap apart. Owned by you.",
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
        <Providers initialState={initialState}>
          <Header />
          <main>{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
