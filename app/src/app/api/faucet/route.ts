import { NextResponse, type NextRequest } from "next/server";
import { createPublicClient, createWalletClient, http, isAddress, parseAbi, parseEther, parseUnits, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";
import { DEPLOYMENT } from "@/lib/generated";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/faucet { address }
 * Gasless testnet faucet. A brand-new wallet has no Base Sepolia ETH, so it can't even pay gas to call
 * the on-chain token faucet. This route sends a little gas ETH plus the five test tokens from a
 * server-held faucet wallet (FAUCET_PRIVATE_KEY). It tops each balance up to the drip amount, so a
 * wallet that already has funds gets nothing, which keeps drains bounded without a database.
 */
const DRIP = [
  { token: DEPLOYMENT.mUSDC, amount: "1000", decimals: 6, code: "mUSDC" },
  { token: DEPLOYMENT.mEURC, amount: "500", decimals: 6, code: "mEURC" },
  { token: DEPLOYMENT.mMXN, amount: "10000", decimals: 6, code: "mMXN" },
  { token: DEPLOYMENT.mBRL, amount: "2500", decimals: 6, code: "mBRL" },
  { token: DEPLOYMENT.MRD, amount: "100", decimals: 18, code: "MRD" },
] as const;
const GAS_DRIP = parseEther("0.0005"); // hundreds of Base Sepolia transactions
const GAS_MIN = parseEther("0.0002");
const ADDRESS_COOLDOWN_MS = 10 * 60_000;
const IP_COOLDOWN_MS = 60_000; // short: many people can share one IP (office, event Wi-Fi)

const abi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function mint(address to, uint256 amount)",
]);

const recent = new Map<string, number>();

/** Best-effort, per serverless instance. Checks both keys before marking either. */
function throttled(addrKey: string, ipKey: string) {
  const now = Date.now();
  for (const [k, t] of recent) if (now - t > ADDRESS_COOLDOWN_MS) recent.delete(k);
  const hit = (k: string, ms: number) => recent.has(k) && now - recent.get(k)! < ms;
  if (hit(addrKey, ADDRESS_COOLDOWN_MS) || hit(ipKey, IP_COOLDOWN_MS)) return true;
  recent.set(addrKey, now);
  recent.set(ipKey, now);
  return false;
}

export async function POST(req: NextRequest) {
  const key = process.env.FAUCET_PRIVATE_KEY as Hex | undefined;
  if (!key) return NextResponse.json({ error: "faucet_not_configured" }, { status: 503 });

  let address: string | undefined;
  try {
    address = (await req.json())?.address;
  } catch {
    /* fallthrough */
  }
  if (!address || !isAddress(address)) return NextResponse.json({ error: "invalid_address" }, { status: 400 });
  const user = address as `0x${string}`;

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (throttled(`a:${user.toLowerCase()}`, `i:${ip}`)) {
    return NextResponse.json({ error: "cooldown", message: "Test funds were just sent. Try again in a minute." }, { status: 429 });
  }

  const transport = http(process.env.NEXT_PUBLIC_RPC_URL || "https://sepolia.base.org", { retryCount: 3 });
  const pub = createPublicClient({ chain: baseSepolia, transport });
  const account = privateKeyToAccount(key);
  const wallet = createWalletClient({ chain: baseSepolia, transport, account });

  try {
    const [eth, ...bals] = await Promise.all([
      pub.getBalance({ address: user }),
      ...DRIP.map((d) => pub.readContract({ address: d.token as `0x${string}`, abi, functionName: "balanceOf", args: [user] })),
    ]);
    const faucetBals = await Promise.all(
      DRIP.map((d) => pub.readContract({ address: d.token as `0x${string}`, abi, functionName: "balanceOf", args: [account.address] })),
    );

    let nonce = await pub.getTransactionCount({ address: account.address, blockTag: "pending" });
    const hashes: Hex[] = [];
    const sent: string[] = [];

    if (eth < GAS_MIN) {
      hashes.push(await wallet.sendTransaction({ to: user, value: GAS_DRIP, nonce: nonce++ }));
      sent.push("0.0005 ETH for gas");
    }
    for (const [i, d] of DRIP.entries()) {
      const target = parseUnits(d.amount, d.decimals);
      if (bals[i] >= target) continue;
      const amt = target - bals[i];
      const fn = faucetBals[i] >= amt ? "transfer" : "mint";
      hashes.push(
        await wallet.writeContract({ address: d.token as `0x${string}`, abi, functionName: fn, args: [user, amt], nonce: nonce++ }),
      );
      sent.push(`${Number(amt) / 10 ** d.decimals} ${d.code}`);
    }

    if (!hashes.length) {
      return NextResponse.json({ ok: true, already: true, message: "This wallet already has test funds." });
    }
    const receipts = await Promise.all(hashes.map((hash) => pub.waitForTransactionReceipt({ hash })));
    const failed = receipts.filter((r) => r.status !== "success").length;
    return NextResponse.json({ ok: failed === 0, hashes, sent }, { status: failed ? 502 : 200 });
  } catch (e) {
    recent.delete(`a:${user.toLowerCase()}`);
    recent.delete(`i:${ip}`);
    const err = e as { shortMessage?: string; message?: string };
    return NextResponse.json({ error: "faucet_failed", message: err.shortMessage || err.message }, { status: 502 });
  }
}
