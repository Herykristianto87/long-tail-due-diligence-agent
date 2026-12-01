import { NextRequest, NextResponse } from "next/server";
import { getTokenPrice } from "@/lib/coingecko";
import { isValidSolanaAddress } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Polling murah: hanya token_price (1 call, cache 60 detik).
export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("addresses") ?? "";
  const addresses = raw
    .split(",")
    .map((a) => a.trim())
    .filter(Boolean)
    .slice(0, 30);
  if (addresses.length === 0) {
    return NextResponse.json({ error: "Parameter ?addresses=... wajib diisi (maks 30 alamat)." }, { status: 400 });
  }
  const invalid = addresses.filter((a) => !isValidSolanaAddress(a));
  if (invalid.length > 0) {
    return NextResponse.json({ error: `Alamat tidak valid: ${invalid.join(", ")}` }, { status: 400 });
  }
  const res = await getTokenPrice(addresses);
  return NextResponse.json({
    prices: res.data ?? {},
    endpoint: res.endpoint,
    fetchedAt: res.fetchedAt,
    status: res.status,
    error: res.error,
  });
}
