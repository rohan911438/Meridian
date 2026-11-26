import { NextResponse, type NextRequest } from "next/server";
import { BaseError, ContractFunctionRevertedError, parseUnits } from "viem";
import { equityOracleAbi, poolAbi, riskAbi } from "@/lib/generated";
import { ADDR, TOKENS } from "@/lib/tokens";
import { STOCKS, STOCK_ADDR, SESSION, type StockKey } from "@/lib/stocks";
import { resolveToken, rpc } from "@/lib/server/chain";

export const dynamic = "force-dynamic";

const cors = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" };

type Leg = { code: string; address: `0x${string}`; decimals: number; stock: boolean };

function resolve(v: string | null): Leg | null {
  const fx = resolveToken(v);
  if (fx) return { code: TOKENS[fx].code, address: TOKENS[fx].address, decimals: TOKENS[fx].decimals, stock: false };
  const raw = v ?? "";
  const up = raw.toUpperCase();
  const s =
    STOCKS[up as StockKey] ?? // TSLA
    STOCKS[up.replace(/C$/, "") as StockKey] ?? // TSLAc (Coinbase symbol)
    (raw.startsWith("m") ? STOCKS[raw.slice(1).toUpperCase() as StockKey] : undefined) ?? // mTSLA (test symbol)
    Object.values(STOCKS).find((x) => x.address.toLowerCase() === raw.toLowerCase());
  return s ? { code: s.key, address: s.address, decimals: s.decimals, stock: true } : null;
}

/**
 * GET /api/quote?in=USDC&out=MXN&amount=200     FX desk
 * GET /api/quote?in=USDC&out=TSLA&amount=500    Stock Desk (stocks trade against USDC)
 * Mirrors MeridianPool.quote(). `in`/`out` accept a currency code, ticker, test-token symbol or address.
 * `amount` is in whole units of the input token.
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const a = resolve(q.get("in"));
  const b = resolve(q.get("out"));
  const amount = q.get("amount");
  const stockDesk = !!(a?.stock || b?.stock);
  const validPair = a && b && (!stockDesk || a.code === "USD" || b.code === "USD" || (a.stock && b.stock));
  if (!a || !b || !validPair || !amount || !/^\d+(\.\d+)?$/.test(amount)) {
    return NextResponse.json(
      {
        error: "bad_request",
        usage: ["/api/quote?in=USDC&out=MXN&amount=200", "/api/quote?in=USDC&out=TSLA&amount=500"],
        currencies: Object.keys(TOKENS),
        stocks: Object.keys(STOCKS),
        note: "Stocks trade against USDC (or each other) on the Stock Desk.",
      },
      { status: 400, headers: cors },
    );
  }
  const pool = stockDesk ? STOCK_ADDR.pool : ADDR.pool;
  const amountIn = parseUnits(amount, a.decimals);
  try {
    const [r, block, session] = await Promise.all([
      rpc.readContract({ address: pool, abi: poolAbi, functionName: "quote", args: [a.address, b.address, amountIn] }),
      rpc.getBlockNumber(),
      stockDesk
        ? rpc.readContract({
            address: STOCK_ADDR.oracle,
            abi: equityOracleAbi,
            functionName: "marketStatus",
            args: [(a.stock ? a : b).address],
          })
        : Promise.resolve(null),
    ]);
    const s = r.spread;
    const risk = stockDesk ? STOCK_ADDR.risk : ADDR.risk;
    const cfgs = (await Promise.all(
      [a.address, b.address].map((t) => rpc.readContract({ address: risk, abi: riskAbi, functionName: "assetConfig", args: [t] })),
    )) as { maxTradeUsdOpen: bigint; maxTradeUsdClosed: bigint }[];
    const caps = [
      Number(r.marketOpenIn ? cfgs[0].maxTradeUsdOpen : cfgs[0].maxTradeUsdClosed) / 1e18,
      Number(r.marketOpenOut ? cfgs[1].maxTradeUsdOpen : cfgs[1].maxTradeUsdClosed) / 1e18,
    ].filter((x) => x > 0);
    const maxTradeUsd = caps.length ? Math.min(...caps) : null;
    const usdIn = Number(r.usdIn) / 1e18;
    const tradable = maxTradeUsd === null || usdIn <= maxTradeUsd;
    return NextResponse.json(
      {
        desk: stockDesk ? "stocks" : "fx",
        in: { currency: a.code, token: a.address, amount, raw: amountIn.toString() },
        out: { currency: b.code, token: b.address, amount: Number(r.amountOut) / 10 ** b.decimals, raw: r.amountOut.toString() },
        rate: Number(r.amountOut) / 10 ** b.decimals / Number(amount),
        midRate: Number(r.priceIn) / Number(r.priceOut),
        feeUsd: Number(r.feeUsd) / 1e18,
        spreadBps: { total: Number(s.total), base: Number(s.base), closed: Number(s.closed), confidence: Number(s.confidence), stale: Number(s.stale), skew: Number(s.skew) },
        marketOpen: { in: r.marketOpenIn, out: r.marketOpenOut },
        usdIn,
        maxTradeUsd,
        tradable,
        ...(tradable ? {} : { reason: "TradeTooLarge" }),
        ...(session
          ? {
              nyse: {
                session: SESSION[Number(session[0])],
                lastClose: Number(session[1]),
                nextOpen: Number(session[2]),
                gapRiskBps: Number(session[3]),
                eventBps: Number(session[4]),
                frozen: session[5],
              },
            }
          : {}),
        block: Number(block),
        execute: { contract: pool, function: "swap(tokenIn, tokenOut, amountIn, minAmountOut, recipient)" },
      },
      { headers: cors },
    );
  } catch (e) {
    const rev = e instanceof BaseError ? e.walk((x) => x instanceof ContractFunctionRevertedError) : null;
    const name = (rev as ContractFunctionRevertedError | null)?.data?.errorName;
    return NextResponse.json({ error: name ?? "quote_failed", tradable: false }, { status: name ? 422 : 502, headers: cors });
  }
}
