import { NextResponse, type NextRequest } from "next/server";
import { BaseError, ContractFunctionRevertedError, parseUnits } from "viem";
import { poolAbi } from "@/lib/generated";
import { ADDR, TOKENS } from "@/lib/tokens";
import { resolveToken, rpc } from "@/lib/server/chain";

export const dynamic = "force-dynamic";

const cors = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" };

/**
 * GET /api/quote?in=USDC&out=MXN&amount=200
 * Mirrors MeridianPool.quote() for aggregators and wallets. `in`/`out` accept a currency code,
 * test-token symbol or token address. `amount` is in whole units of the input token.
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const tin = resolveToken(q.get("in"));
  const tout = resolveToken(q.get("out"));
  const amount = q.get("amount");
  if (!tin || !tout || !amount || !/^\d+(\.\d+)?$/.test(amount)) {
    return NextResponse.json(
      { error: "bad_request", usage: "/api/quote?in=USDC&out=MXN&amount=200", currencies: Object.keys(TOKENS) },
      { status: 400, headers: cors },
    );
  }
  const a = TOKENS[tin],
    b = TOKENS[tout];
  const amountIn = parseUnits(amount, a.decimals);
  try {
    const [r, block] = await Promise.all([
      rpc.readContract({ address: ADDR.pool, abi: poolAbi, functionName: "quote", args: [a.address, b.address, amountIn] }),
      rpc.getBlockNumber(),
    ]);
    const s = r.spread;
    return NextResponse.json(
      {
        in: { currency: a.code, token: a.address, amount: amount, raw: amountIn.toString() },
        out: { currency: b.code, token: b.address, amount: Number(r.amountOut) / 10 ** b.decimals, raw: r.amountOut.toString() },
        rate: Number(r.amountOut) / 10 ** b.decimals / Number(amount),
        midRate: Number(r.priceIn) / Number(r.priceOut),
        feeUsd: Number(r.feeUsd) / 1e18,
        spreadBps: { total: Number(s.total), base: Number(s.base), closed: Number(s.closed), confidence: Number(s.confidence), stale: Number(s.stale), skew: Number(s.skew) },
        marketOpen: { in: r.marketOpenIn, out: r.marketOpenOut },
        block: Number(block),
        execute: { contract: ADDR.pool, function: "swap(tokenIn, tokenOut, amountIn, minAmountOut, recipient)" },
      },
      { headers: cors },
    );
  } catch (e) {
    const rev = e instanceof BaseError ? e.walk((x) => x instanceof ContractFunctionRevertedError) : null;
    const name = (rev as ContractFunctionRevertedError | null)?.data?.errorName;
    return NextResponse.json({ error: name ?? "quote_failed", tradable: false }, { status: name ? 422 : 502, headers: cors });
  }
}
