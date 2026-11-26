import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Not available in your region · Meridian",
  robots: { index: false },
};

export default function Restricted() {
  return (
    <div className="mx-auto grid min-h-[70vh] max-w-xl place-items-center px-4 text-center">
      <div>
        <div className="label">Stock Desk</div>
        <h1 className="mt-4 text-4xl font-semibold tracking-tightest">
          Not available <em className="font-serif font-normal italic text-gradient">where you are.</em>
        </h1>
        <p className="mt-5 text-white/55">
          Tokenized stocks aren&apos;t offered to people in the United States, so the Stock Desk is closed to US visitors,
          even on testnet. The FX desk is open to everyone.
        </p>
        <Link href="/send" className="btn-primary mt-8 inline-flex">
          Go to the FX desk
        </Link>
      </div>
    </div>
  );
}
