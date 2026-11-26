import { NextResponse, type NextRequest } from "next/server";

/**
 * Tokenized stocks are not offered to US persons, so the Stock Desk is geoblocked for US visitors.
 * Vercel sets x-vercel-ip-country at the edge; locally the header is absent and the page stays open.
 * Note: this is a front-end control. The contracts are permissionless testnet contracts.
 */
export function middleware(req: NextRequest) {
  const country = req.headers.get("x-vercel-ip-country");
  if (country === "US") {
    const url = req.nextUrl.clone();
    url.pathname = "/stocks/restricted";
    return NextResponse.rewrite(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/stocks"] };
