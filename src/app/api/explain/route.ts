import { NextRequest, NextResponse } from "next/server";
import { getSolPrice, getTokenData, getTokenInfo, getTokenPrice, num } from "@/lib/coingecko";
import { explainMove, type MoveSnapshot } from "@/lib/explain";
import { validateAddress } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/explain { address, before?: MoveSnapshot }
// Menjelaskan pergerakan tajam dari data CoinGecko yang SUDAH diambil —
// tidak memakai berita/sosial, tidak mengarang penyebab. Jendela: 1 jam bila
// data h1 tersedia, kalau tidak fallback ke 24 jam (price_change h24 +
// /simple/price usd_24h_change — /simple/price tidak mengembalikan 1 jam).
// Bila `before` tidak dikirim, snapshot awal jendela direkonstruksi dari
// perubahan harga CoinGecko; likuiditas & holder awal jendela tidak
// diketahui → null (jujur, bullet terkait di-skip oleh explainMove).
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body harus JSON { address }." }, { status: 400 });
  }
  const address = (body as { address?: unknown })?.address;
  const v = validateAddress(address);
  if (!v.ok) {
    return NextResponse.json({ error: v.error }, { status: 400 });
  }
  const addr = v.address;
  const suppliedBefore = (body as { before?: unknown })?.before as Partial<MoveSnapshot> | undefined;
  const cleanNum = (x: unknown): number | null =>
    typeof x === "number" && Number.isFinite(x) ? x : null;

  const [tokenData, price, sol, info] = await Promise.all([
    getTokenData(addr),
    getTokenPrice([addr]),
    getSolPrice(),
    getTokenInfo(addr),
  ]);

  const attr = tokenData.data?.data?.attributes ?? null;
  const infoAttr = info.data?.data?.attributes ?? null;
  const priceEntry = price.data ? Object.values(price.data)[0] : null;
  const solEntry = sol.data?.solana ?? null;
  const fetchedAt = new Date().toISOString();

  const priceUsd = num(attr?.price_usd) ?? priceEntry?.usd ?? null;
  const change1hPct = num(attr?.price_change_percentage?.h1) ?? null;
  const change24hPct = num(attr?.price_change_percentage?.h24) ?? priceEntry?.usd_24h_change ?? null;
  const volume1hUsd = num(attr?.volume_usd?.h1) ?? null;
  const volume24hUsd = num(attr?.volume_usd?.h24) ?? priceEntry?.usd_24h_vol ?? null;
  const liquidityUsd = num(attr?.reserve_in_usd) ?? priceEntry?.total_reserve_in_usd ?? null;
  const holderCount = infoAttr?.holders?.count ?? null;
  const top10Pct = infoAttr?.holders?.distribution_percentage?.top_10 ?? null;
  const solChange24hPct = solEntry?.usd_24h_change ?? null;

  // Jendela pergerakan: pakai 1 jam bila data h1 ada; kalau tidak, fallback
  // ke 24 jam (data h1 sering null di mode Demo, dan /simple/price memang
  // tidak mengembalikan perubahan 1 jam). Jendela yang dipakai dicatat di
  // windowLabel supaya teks penjelasan tidak salah klaim.
  const use24h = change1hPct === null && change24hPct !== null;
  const windowLabel: "1 jam" | "24 jam" = use24h ? "24 jam" : "1 jam";
  const movePct = use24h ? change24hPct : change1hPct;

  const after: MoveSnapshot = {
    priceUsd,
    priceChange1hPct: movePct,
    volume1hUsd: use24h ? null : volume1hUsd,
    volume24hUsd,
    liquidityUsd,
    holderCount,
    top10Pct,
    solChange1hPct: use24h ? solChange24hPct : null,
    fetchedAt,
    windowLabel,
  };

  // Snapshot "sebelum": dari client bila dikirim, kalau tidak rekonstruksi
  // harga awal jendela dari perubahan harga CoinGecko (h1 atau h24, sesuai
  // windowLabel). Likuiditas & holder awal jendela tidak diketahui → null
  // (jujur, bullet terkait di-skip oleh explainMove).
  let before: MoveSnapshot;
  let beforeSource: string;
  if (suppliedBefore && cleanNum(suppliedBefore.priceUsd) !== null) {
    before = {
      priceUsd: cleanNum(suppliedBefore.priceUsd),
      priceChange1hPct: cleanNum(suppliedBefore.priceChange1hPct),
      volume1hUsd: cleanNum(suppliedBefore.volume1hUsd),
      volume24hUsd: cleanNum(suppliedBefore.volume24hUsd),
      liquidityUsd: cleanNum(suppliedBefore.liquidityUsd),
      holderCount: cleanNum(suppliedBefore.holderCount),
      top10Pct: cleanNum(suppliedBefore.top10Pct),
      solChange1hPct: cleanNum(suppliedBefore.solChange1hPct),
      fetchedAt: typeof suppliedBefore.fetchedAt === "string" ? suppliedBefore.fetchedAt : fetchedAt,
      windowLabel: suppliedBefore.windowLabel === "24 jam" ? "24 jam" : "1 jam",
    };
    beforeSource = "snapshot dari client (watchlist/analisis sebelumnya)";
  } else {
    const priceAtWindowStart =
      priceUsd !== null && movePct !== null ? priceUsd / (1 + movePct / 100) : null;
    before = {
      priceUsd: priceAtWindowStart,
      priceChange1hPct: null,
      volume1hUsd: null,
      volume24hUsd,
      liquidityUsd: null,
      holderCount: null,
      top10Pct: null,
      solChange1hPct: null,
      fetchedAt,
      windowLabel,
    };
    beforeSource = `rekonstruksi harga awal ${windowLabel} dari price_change ${windowLabel === "24 jam" ? "h24" : "h1"} CoinGecko; likuiditas & holder awal jendela tidak tersedia`;
  }

  const explanation = explainMove(before, after);

  const missing: string[] = [];
  if (priceUsd === null) missing.push("harga kini");
  if (movePct === null) missing.push("perubahan harga 1 jam dan 24 jam");
  if (volume1hUsd === null && !use24h) missing.push("volume 1 jam");
  if (volume24hUsd === null) missing.push("volume 24 jam");
  if (liquidityUsd === null) missing.push("likuiditas");
  if (holderCount === null) missing.push("jumlah holder");
  if (after.solChange1hPct === null) missing.push(`pergerakan SOL ${windowLabel}`);

  return NextResponse.json({
    address: addr,
    name: attr?.name ?? infoAttr?.name ?? null,
    symbol: attr?.symbol ?? infoAttr?.symbol ?? null,
    windowLabel,
    explanation,
    after,
    before,
    beforeSource,
    missing,
    sources: {
      tokenData: { endpoint: tokenData.endpoint, fetchedAt: tokenData.fetchedAt, status: tokenData.status },
      price: { endpoint: price.endpoint, fetchedAt: price.fetchedAt, status: price.status },
      sol: { endpoint: sol.endpoint, fetchedAt: sol.fetchedAt, status: sol.status },
      info: { endpoint: info.endpoint, fetchedAt: info.fetchedAt, status: info.status },
    },
    fetchedAt,
  });
}
