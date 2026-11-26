import { NextResponse } from "next/server";

/**
 * Same-origin proxy to the Coinbase Developer Platform paymaster.
 * The CDP endpoint embeds an API key, so it lives only in the server env (PAYMASTER_URL)
 * and never ships in the browser bundle. Only the ERC-7677 paymaster methods are forwarded;
 * which contracts get sponsored is enforced by the allowlist in the CDP dashboard.
 */
const ALLOWED = new Set(["pm_getPaymasterStubData", "pm_getPaymasterData", "pm_sponsorUserOperation"]);

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: cors });
}

export async function POST(req: Request) {
  const upstream = process.env.PAYMASTER_URL;
  if (!upstream) return NextResponse.json({ error: "paymaster not configured" }, { status: 503, headers: cors });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400, headers: cors });
  }
  const calls = Array.isArray(body) ? body : [body];
  if (calls.length === 0 || calls.length > 5 || !calls.every((c) => ALLOWED.has((c as { method?: string })?.method ?? ""))) {
    return NextResponse.json({ error: "method not allowed" }, { status: 400, headers: cors });
  }

  const res = await fetch(upstream, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const text = await res.text();
  return new NextResponse(text, { status: res.status, headers: { ...cors, "content-type": "application/json" } });
}
