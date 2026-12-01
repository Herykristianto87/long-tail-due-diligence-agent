import { NextRequest, NextResponse } from "next/server";
import {
  getHoldersChart,
  getTokenData,
  getTokenInfo,
  getTokenOhlcv,
  getTokenPrice,
  getTopHolders,
  getTopPools,
  num,
  type SourceResult,
} from "@/lib/coingecko";
import { hasAnyData, scoreToken, type ScoringInput } from "@/lib/scoring";
import { getMintAuthorities } from "@/lib/solana";
import { validateAddress } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function srcMeta(r: SourceResult<unknown>) {
  return { endpoint: r.endpoint, fetchedAt: r.fetchedAt, status: r.status, error: r.error };
}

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

  const [price, tokenData, info, pools, ohlcvDay, ohlcvHour, topHolders, holdersChart, rpcMint] = await Promise.all([
    getTokenPrice([addr]),
    getTokenData(addr),
    getTokenInfo(addr),
    getTopPools(addr),
    getTokenOhlcv(addr, "day"),
    getTokenOhlcv(addr, "hour"),
    getTopHolders(addr),
    getHoldersChart(addr, 7),
    // Sumber kedua otoritas mint/freeze (ground truth on-chain); gagal RPC
    // tidak menggagalkan analisis — scoring fallback ke CoinGecko.
    getMintAuthorities(addr),
  ]);

  const sources = {
    price: srcMeta(price),
    tokenData: srcMeta(tokenData),
    info: srcMeta(info),
    pools: srcMeta(pools),
    ohlcvDay: srcMeta(ohlcvDay),
    ohlcvHour: srcMeta(ohlcvHour),
    topHolders: srcMeta(topHolders),
    holdersChart: srcMeta(holdersChart),
    rpcMint: {
      endpoint: "Solana RPC getAccountInfo (jsonParsed) — api.mainnet-beta.solana.com",
      fetchedAt: rpcMint.fetchedAt,
      status: rpcMint.status,
      error: rpcMint.error,
    },
  };

  const input: ScoringInput = {
    price: price.data,
    tokenData: tokenData.data,
    info: info.data,
    pools: pools.data,
    ohlcvDay: ohlcvDay.data,
    ohlcvHour: ohlcvHour.data,
    topHolders: topHolders.data,
    holdersChart: holdersChart.data,
    rpcMint,
    sources: Object.fromEntries(
      Object.entries(sources).map(([k, s]) => [k, { endpoint: s.endpoint, fetchedAt: s.fetchedAt, status: s.status }]),
    ),
  };

  if (!hasAnyData(input)) {
    return NextResponse.json({
      address: addr,
      verdict: "INSUFFICIENT_DATA",
      score: null,
      name: null,
      symbol: null,
      message:
        "Tidak ada data CoinGecko untuk alamat ini — token belum ada pool terdeteksi, alamat salah jaringan, atau CoinGecko belum mengindeksnya. Cek ulang nanti.",
      sources,
      fetchedAt: new Date().toISOString(),
    });
  }

  const result = scoreToken(input);
  const attr = tokenData.data?.data?.attributes;
  const infoAttr = info.data?.data?.attributes;
  const priceEntry = price.data ? Object.values(price.data)[0] : null;

  const degraded: string[] = [];
  for (const [key, s] of Object.entries(sources)) {
    if (s.status !== "ok") degraded.push(`${key}: ${s.status}${s.error ? ` (${s.error})` : ""}`);
  }

  const ohlcvDayList = ohlcvDay.data?.data?.attributes?.ohlcv_list ?? [];
  const ohlcvHourList = ohlcvHour.data?.data?.attributes?.ohlcv_list ?? [];

  return NextResponse.json({
    address: addr,
    name: attr?.name ?? infoAttr?.name ?? null,
    symbol: attr?.symbol ?? infoAttr?.symbol ?? null,
    coingeckoCoinId: attr?.coingecko_coin_id ?? infoAttr?.coingecko_coin_id ?? null,
    priceUsd: num(attr?.price_usd) ?? priceEntry?.usd ?? null,
    priceChange24hPct: priceEntry?.usd_24h_change ?? num(attr?.price_change_percentage?.h24) ?? null,
    marketCapUsd: num(attr?.market_cap_usd) ?? priceEntry?.usd_market_cap ?? null,
    fdvUsd: num(attr?.fdv_usd) ?? null,
    volume24hUsd: num(attr?.volume_usd?.h24) ?? priceEntry?.usd_24h_vol ?? null,
    verdict: result.verdict,
    score: result.score,
    pillars: result.pillars,
    checks: result.checks,
    redFlags: result.redFlags,
    pools: (pools.data?.data ?? []).slice(0, 5).map((p) => ({
      name: p.attributes?.name ?? null,
      dex: p.attributes?.dex ?? null,
      reserveUsd: num(p.attributes?.reserve_in_usd),
      volume24hUsd: num(p.attributes?.volume_usd?.h24),
      createdAt: p.attributes?.pool_created_at ?? null,
      lockedLiquidityPct: p.attributes?.locked_liquidity_percentage ?? null,
    })),
    ohlcvDay: ohlcvDayList.map((c) => ({ t: c[0], o: c[1], h: c[2], l: c[3], c: c[4], v: c[5] })),
    ohlcvHour: ohlcvHourList.map((c) => ({ t: c[0], o: c[1], h: c[2], l: c[3], c: c[4], v: c[5] })),
    topHolders: (topHolders.data?.data?.attributes?.holders ?? []).slice(0, 10).map((h) => ({
      address: h.address ?? null,
      amount: h.amount ?? null,
      percentage: h.percentage ?? null,
      valueUsd: h.value_usd ?? null,
    })),
    holderCount: infoAttr?.holders?.count ?? null,
    holderDistribution: infoAttr?.holders?.distribution_percentage ?? null,
    holdersChart: (holdersChart.data?.data?.attributes?.holder_count ?? []).map(([t, n]) => ({ t, n })),
    gtScore: infoAttr?.gt_score ?? null,
    gtVerified: infoAttr?.gt_verified ?? null,
    mintAuthorities: {
      status: rpcMint.status,
      programOwner: rpcMint.programOwner,
      mintAuthority: rpcMint.mintAuthority,
      freezeAuthority: rpcMint.freezeAuthority,
      mintAuthorityExecutable: rpcMint.mintAuthorityExecutable,
      freezeAuthorityExecutable: rpcMint.freezeAuthorityExecutable,
      extensions: rpcMint.extensions,
      fetchedAt: rpcMint.fetchedAt,
      error: rpcMint.error ?? null,
    },
    degraded,
    sources,
    fetchedAt: new Date().toISOString(),
  });
}
