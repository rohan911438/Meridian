import { NextResponse } from "next/server";
import { computeStats } from "@/lib/server/chain";

export const revalidate = 30;

/** GET /api/stats: volume, fees, NAV, spread history and recent swaps, indexed from on-chain events. */
export async function GET() {
  try {
    const stats = await computeStats();
    return NextResponse.json(stats, {
      headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120", "Access-Control-Allow-Origin": "*" },
    });
  } catch (e) {
    return NextResponse.json({ error: "indexer_unavailable", detail: String((e as Error).message) }, { status: 503 });
  }
}
