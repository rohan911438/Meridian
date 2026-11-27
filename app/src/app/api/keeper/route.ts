import { NextResponse } from "next/server";
import { keeperTick } from "@/lib/server/keeper";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/keeper  (also GET, so a free external cron can ping it)
 * Runs one idempotent keeper tick. The app calls this when a quote comes back StalePrice,
 * so the oracle heals itself instead of waiting on GitHub's throttled cron.
 * Transactions are only sent when a feed is actually due, so the endpoint is safe to expose.
 */
async function handle() {
  const r = await keeperTick();
  return NextResponse.json(r, { status: r.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}

export const POST = handle;
export const GET = handle;
