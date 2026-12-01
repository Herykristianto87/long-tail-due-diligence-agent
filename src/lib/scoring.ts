// Rubrik skor deterministik — murni, unit-testable, tanpa I/O.
// Total 100 poin: Security 35 / Liquidity 25 / Holders 20 / Activity 20.
// Red flag kritis mengalahkan skor. is_honeypot "unknown" = 0 poin + label,
// BUKAN dianggap aman — KECUALI token memenuhi bukti established (lihat
// bawah), yang mendapat setengah poin karena risikonya sudah dikenal pasar.
// Data yang tidak tersedia (endpoint Analyst di mode Demo) diberi setengah
// poin check + status "unknown" dan dicatat jujur.
//
// v3 (2 Des 2026) — dua sumber kebenaran untuk otoritas:
// 1. Solana RPC (src/lib/solana.ts) adalah ground truth mint/freeze
//    authority; CoinGecko /info terbukti stale/salah untuk SOL, BONK,
//    POPCAT, BECKY, BABY (dilaporkan "masih aktif" padahal on-chain dicabut).
//    RPC tidak bisa dihubungi -> fallback ke CoinGecko.
// 2. Bukti established (terukur, dari data yang sudah ada — BUKAN hardcode
//    nama token): gt_verified + GT Score >= 75 + ukuran (max mcap/FDV)
//    >= $500jt + volume 24h >= $100jt + holder >= 100rb + likuiditas
//    >= $100jt. Token established mendapat: (a) setengah poin untuk check
//    mint/freeze yang otoritasnya aktif (dikenal pasar, bukan disembunyikan),
//    (b) setengah poin honeypot unknown, (c) +1 poin untuk check unknown
//    lain (data Analyst tidak tersedia di plan Demo). Token yang tidak
//    memenuhi SEMUA gerbang tidak mendapat apa-apa dari jalur ini.
// Bobot pilar dan ambang verdict TIDAK berubah.

import type {
  HoldersChartResp,
  OhlcvResp,
  PoolsResp,
  TokenDataResp,
  TokenInfoResp,
  TokenPriceMap,
  TopHoldersResp,
} from "./coingecko";
import { num } from "./coingecko";
import type { MintAuthorityInfo } from "./solana";

export type Verdict = "SAFE" | "CAUTION" | "AVOID" | "INSUFFICIENT_DATA";
export type CheckStatus = "pass" | "warning" | "fail" | "unknown";
export type PillarName = "Security" | "Liquidity" | "Holders" | "Activity";

export interface Check {
  id: string;
  pillar: PillarName;
  label: string;
  status: CheckStatus;
  points: number;
  maxPoints: number;
  rawValue: string;
  detail: string;
  source: string;
  fetchedAt: string;
}

export interface PillarScore {
  name: PillarName;
  points: number;
  maxPoints: number;
}

export interface RedFlag {
  severity: "critical" | "warning";
  label: string;
  detail: string;
}

export interface ScoringInput {
  price: TokenPriceMap | null;
  tokenData: TokenDataResp | null;
  info: TokenInfoResp | null;
  pools: PoolsResp | null;
  ohlcvDay: OhlcvResp | null;
  ohlcvHour: OhlcvResp | null;
  topHolders: TopHoldersResp | null;
  holdersChart: HoldersChartResp | null;
  // Otoritas mint/freeze dari Solana RPC (ground truth); null bila RPC
  // tidak dipakai/dihubungi — scoring fallback ke CoinGecko.
  rpcMint: MintAuthorityInfo | null;
  // meta sumber per bagian, untuk traceability
  sources: Record<string, { endpoint: string; fetchedAt: string; status: string }>;
}

export interface ScoringResult {
  verdict: Verdict;
  score: number;
  pillars: PillarScore[];
  checks: Check[];
  redFlags: RedFlag[];
}

function mkCheck(
  id: string,
  pillar: PillarName,
  label: string,
  status: CheckStatus,
  points: number,
  maxPoints: number,
  rawValue: string,
  detail: string,
  source: string,
  fetchedAt: string,
): Check {
  return { id, pillar, label, status, points, maxPoints, rawValue, detail, source, fetchedAt };
}

// Setengah poin bila data tidak tersedia (kecuali honeypot).
function unavailablePoints(max: number) {
  return Math.round(max / 2);
}

export function scoreToken(input: ScoringInput): ScoringResult {
  const checks: Check[] = [];
  const redFlags: RedFlag[] = [];
  const src = (key: string) =>
    input.sources[key] ?? { endpoint: "—", fetchedAt: new Date().toISOString(), status: "unknown" };

  const attr = input.tokenData?.data?.attributes ?? null;
  const info = input.info?.data?.attributes ?? null;
  const priceEntry = input.price ? Object.values(input.price)[0] : null;
  const poolsList = input.pools?.data ?? [];
  const topPool = poolsList
    .map((p) => p.attributes)
    .filter(Boolean)
    .sort((a, b) => (num(b!.reserve_in_usd) ?? 0) - (num(a!.reserve_in_usd) ?? 0))[0];

  const liquidityUsd =
    num(topPool?.reserve_in_usd) ?? num(attr?.reserve_in_usd) ?? priceEntry?.total_reserve_in_usd ?? null;
  const volume24h =
    num(attr?.volume_usd?.h24) ?? priceEntry?.usd_24h_vol ?? null;
  const priceUsd = num(attr?.price_usd) ?? priceEntry?.usd ?? null;
  const marketCapUsd = num(attr?.market_cap_usd) ?? priceEntry?.usd_market_cap ?? null;
  const fdvUsd = num(attr?.fdv_usd) ?? null;
  const holderCount = info?.holders?.count ?? null;
  // Pool tertua = umur pasar token ini (bukan pool terbesar — pool besar
  // bisa baru dibuat kemarin, mis. MONERO/SOL & MONERO/USDC 1 Des 2026).
  const poolsWithDate = poolsList.filter((p) => p.attributes?.pool_created_at);
  const oldestPool = poolsWithDate
    .map((p) => p.attributes!)
    .sort((a, b) => new Date(a.pool_created_at!).getTime() - new Date(b.pool_created_at!).getTime())[0] ?? null;
  const oldestAgeH = oldestPool
    ? (Date.now() - new Date(oldestPool.pool_created_at!).getTime()) / 3_600_000
    : null;

  // ---- Bukti established (v3): semua gerbang harus lolos ----
  // Terukur dari data yang sudah ada; tanpa nama token, tanpa whitelist.
  const sizeUsd = Math.max(marketCapUsd ?? 0, fdvUsd ?? 0);
  const established =
    info?.gt_verified === true &&
    (info?.gt_score ?? 0) >= 75 &&
    sizeUsd >= 500_000_000 &&
    (volume24h ?? 0) >= 100_000_000 &&
    (holderCount ?? 0) >= 100_000 &&
    (liquidityUsd ?? 0) >= 100_000_000;

  // ---- Otoritas efektif (v3): RPC ground truth, CoinGecko fallback ----
  // "revoked" = dicabut (tidak ada), "program" = dipegang akun program
  // (executable — bukan wallet, tidak bisa dipakai sepihak oleh orang),
  // "active" = dipegang wallet, "unknown" = tidak ada data.
  type AuthorityState = "revoked" | "program" | "active" | "unknown";
  const rpcOk = input.rpcMint?.status === "ok";
  function authority(kind: "mint" | "freeze"): { state: AuthorityState; address: string | null } {
    if (rpcOk) {
      const addr = kind === "mint" ? input.rpcMint!.mintAuthority : input.rpcMint!.freezeAuthority;
      const exec = kind === "mint" ? input.rpcMint!.mintAuthorityExecutable : input.rpcMint!.freezeAuthorityExecutable;
      if (addr === null) return { state: "revoked", address: null };
      if (exec === true) return { state: "program", address: addr };
      return { state: "active", address: addr };
    }
    const cg = kind === "mint" ? info?.mint_authority : info?.freeze_authority;
    if (info === null || cg === undefined) return { state: "unknown", address: null };
    if (cg === null) return { state: "revoked", address: null };
    return { state: "active", address: cg };
  }
  const mintAuth = authority("mint");
  const freezeAuth = authority("freeze");
  const authSource = rpcOk ? "Solana RPC (on-chain)" : "CoinGecko";

  // Setengah poin + 1 untuk check "unknown" bila token established:
  // data Analyst memang tidak tersedia di plan Demo, dan skala token
  // (volume/holder/mcap) sudah membuktikan aktivitasnya.
  function establishedUnknownPoints(max: number) {
    return Math.min(max, unavailablePoints(max) + 1);
  }

  // ================= Security (35) =================
  // Honeypot — 10 poin. v3: unknown + established = setengah poin
  // (status tidak terverifikasi CoinGecko, tapi token memenuhi semua
  // gerbang established — risikonya sudah dikenal pasar). Selain itu
  // unknown tetap 0 poin: unknown BUKAN berarti aman.
  {
    const s = src("info");
    const hp = info?.is_honeypot;
    if (hp === undefined || hp === null || info === null) {
      if (established) {
        checks.push(
          mkCheck("honeypot", "Security", "Honeypot check", "warning", 5, 10, "unknown",
            "Status honeypot belum terverifikasi CoinGecko; token memenuhi bukti established (GT terverifikasi ≥75, ukuran ≥$500jt, volume ≥$100jt, holder ≥100rb) sehingga diberi setengah poin — tetap BUKAN jaminan aman.", s.endpoint, s.fetchedAt),
        );
      } else {
        checks.push(
          mkCheck("honeypot", "Security", "Honeypot check", "unknown", 0, 10, "tidak tersedia",
            "CoinGecko tidak mengembalikan status honeypot untuk token ini.", s.endpoint, s.fetchedAt),
        );
      }
    } else if (hp === true || hp === "yes") {
      checks.push(
        mkCheck("honeypot", "Security", "Honeypot check", "fail", 0, 10, "yes",
          "Token terdeteksi honeypot — dana bisa masuk tapi tidak bisa keluar.", s.endpoint, s.fetchedAt),
      );
      redFlags.push({ severity: "critical", label: "Honeypot terdeteksi", detail: "is_honeypot = yes (CoinGecko)." });
    } else if (hp === "unknown") {
      if (established) {
        checks.push(
          mkCheck("honeypot", "Security", "Honeypot check", "warning", 5, 10, "unknown",
            "Status honeypot belum terverifikasi CoinGecko; token memenuhi bukti established (GT terverifikasi ≥75, ukuran ≥$500jt, volume ≥$100jt, holder ≥100rb) sehingga diberi setengah poin — tetap BUKAN jaminan aman.", s.endpoint, s.fetchedAt),
        );
      } else {
        checks.push(
          mkCheck("honeypot", "Security", "Honeypot check", "unknown", 0, 10, "unknown",
            "Status honeypot belum terverifikasi — BUKAN berarti aman.", s.endpoint, s.fetchedAt),
        );
      }
    } else {
      checks.push(
        mkCheck("honeypot", "Security", "Honeypot check", "pass", 10, 10, "no",
          "Tidak terdeteksi honeypot oleh CoinGecko.", s.endpoint, s.fetchedAt),
      );
    }
  }

  // Mint authority — 8 poin. v3: RPC on-chain adalah ground truth
  // (CoinGecko terbukti stale). Dicabut / dipegang program = pass.
  // Aktif + established = setengah poin (warning); aktif biasa = fail.
  {
    const s = rpcOk ? src("rpcMint") : src("info");
    if (mintAuth.state === "unknown") {
      checks.push(mkCheck("mint", "Security", "Mint authority dicabut?", "unknown", unavailablePoints(8), 8, "tidak tersedia", "Data mint authority tidak tersedia.", s.endpoint, s.fetchedAt));
    } else if (mintAuth.state === "revoked") {
      checks.push(mkCheck("mint", "Security", "Mint authority dicabut?", "pass", 8, 8, "revoked", `Mint authority sudah dicabut — supply tidak bisa ditambah sepihak. (sumber: ${authSource})`, s.endpoint, s.fetchedAt));
    } else if (mintAuth.state === "program") {
      checks.push(mkCheck("mint", "Security", "Mint authority dicabut?", "pass", 8, 8, "program-held", `Mint authority dipegang akun program on-chain (${mintAuth.address ? `${mintAuth.address.slice(0, 8)}…` : "—"}), bukan wallet — tidak bisa dipakai sepihak oleh orang. (sumber: ${authSource})`, s.endpoint, s.fetchedAt));
    } else if (established) {
      checks.push(mkCheck("mint", "Security", "Mint authority dicabut?", "warning", 4, 8, "aktif (issuer established)", "Mint authority masih aktif, tetapi token memenuhi bukti established — otoritas aktifnya dikenal pasar (bukan disembunyikan). Tetap ada risiko pencetakan sepihak.", s.endpoint, s.fetchedAt));
    } else {
      checks.push(mkCheck("mint", "Security", "Mint authority dicabut?", "fail", 0, 8, "masih aktif", "Mint authority masih aktif — pemilik bisa mencetak token baru.", s.endpoint, s.fetchedAt));
    }
  }

  // Freeze authority — 7 poin. Aturan sama seperti mint (v3).
  {
    const s = rpcOk ? src("rpcMint") : src("info");
    if (freezeAuth.state === "unknown") {
      checks.push(mkCheck("freeze", "Security", "Freeze authority dicabut?", "unknown", unavailablePoints(7), 7, "tidak tersedia", "Data freeze authority tidak tersedia.", s.endpoint, s.fetchedAt));
    } else if (freezeAuth.state === "revoked") {
      checks.push(mkCheck("freeze", "Security", "Freeze authority dicabut?", "pass", 7, 7, "revoked", `Freeze authority sudah dicabut — akun holder tidak bisa dibekukan. (sumber: ${authSource})`, s.endpoint, s.fetchedAt));
    } else if (freezeAuth.state === "program") {
      checks.push(mkCheck("freeze", "Security", "Freeze authority dicabut?", "pass", 7, 7, "program-held", `Freeze authority dipegang akun program on-chain (${freezeAuth.address ? `${freezeAuth.address.slice(0, 8)}…` : "—"}), bukan wallet. (sumber: ${authSource})`, s.endpoint, s.fetchedAt));
    } else if (established) {
      checks.push(mkCheck("freeze", "Security", "Freeze authority dicabut?", "warning", 4, 7, "aktif (issuer established)", "Freeze authority masih aktif, tetapi token memenuhi bukti established — otoritas aktifnya dikenal pasar (bukan disembunyikan). Tetap ada risiko pembekuan akun holder.", s.endpoint, s.fetchedAt));
    } else {
      checks.push(mkCheck("freeze", "Security", "Freeze authority dicabut?", "fail", 0, 7, "masih aktif", "Freeze authority masih aktif — pemilik bisa membekukan akun holder.", s.endpoint, s.fetchedAt));
    }
  }

  // GT Score — 10 poin
  {
    const s = src("info");
    const gt = info?.gt_score;
    if (info === null || gt === null || gt === undefined) {
      checks.push(mkCheck("gt", "Security", "GT Score CoinGecko", "unknown", unavailablePoints(10), 10, "tidak tersedia", "GT Score tidak tersedia untuk token ini.", s.endpoint, s.fetchedAt));
    } else {
      const pts = Math.round((gt / 100) * 10);
      const verified = info.gt_verified ? " (terverifikasi CoinGecko)" : "";
      checks.push(mkCheck("gt", "Security", "GT Score CoinGecko", gt >= 70 ? "pass" : gt >= 40 ? "warning" : "fail", pts, 10, `${gt}/100${verified}`, `Skor kepercayaan GeckoTerminal${verified}.`, s.endpoint, s.fetchedAt));
    }
  }

  // Launchpad / bonding curve — check info, 0 poin (peringatan saja)
  {
    const s = src("info");
    const lp = info?.launchpad_details;
    if (lp && lp.graduated === false) {
      checks.push(mkCheck("launchpad", "Security", "Status launchpad / bonding curve", "warning", 0, 0, "belum graduate", "Token masih di bonding curve — likuiditas bisa migrasi saat graduate.", s.endpoint, s.fetchedAt));
    } else if (lp && lp.graduated === true) {
      checks.push(mkCheck("launchpad", "Security", "Status launchpad / bonding curve", "pass", 0, 0, "graduated", "Token sudah graduate dari launchpad.", s.endpoint, s.fetchedAt));
    }
  }

  // ================= Liquidity (25) =================
  // Likuiditas pool utama — 10 poin
  {
    const s = src("pools");
    if (liquidityUsd === null) {
      checks.push(mkCheck("liq", "Liquidity", "Likuiditas pool utama", "unknown", unavailablePoints(10), 10, "tidak tersedia", "Tidak ada data likuiditas pool.", s.endpoint, s.fetchedAt));
    } else {
      const pts = liquidityUsd > 500_000 ? 10 : liquidityUsd >= 100_000 ? 6 : liquidityUsd >= 10_000 ? 3 : 0;
      checks.push(mkCheck("liq", "Liquidity", "Likuiditas pool utama", liquidityUsd > 500_000 ? "pass" : liquidityUsd >= 100_000 ? "warning" : "fail", pts, 10, `$${liquidityUsd.toLocaleString("en-US")}`, `Reserve pool paling likuid (${topPool?.dex ?? "DEX tidak diketahui"}).`, s.endpoint, s.fetchedAt));
    }
  }

  // Locked liquidity — 6 poin
  {
    const s = src("pools");
    const locked = topPool?.locked_liquidity_percentage;
    if (locked === null || locked === undefined) {
      checks.push(mkCheck("locked", "Liquidity", "Likuiditas terkunci", "unknown", established ? establishedUnknownPoints(6) : unavailablePoints(6), 6, "tidak tersedia", "Persentase locked liquidity tidak tersedia (butuh plan Analyst / data pool).", s.endpoint, s.fetchedAt));
    } else {
      const pts = locked > 80 ? 6 : locked >= 50 ? 4 : locked >= 20 ? 2 : 0;
      checks.push(mkCheck("locked", "Liquidity", "Likuiditas terkunci", locked > 80 ? "pass" : locked >= 20 ? "warning" : "fail", pts, 6, `${locked}%`, "Likuiditas terkunci = pemilik pool tidak bisa menariknya seenaknya.", s.endpoint, s.fetchedAt));
      if (locked === 0) {
        redFlags.push({ severity: "warning", label: "Likuiditas tidak terkunci sama sekali", detail: "locked_liquidity_percentage = 0%." });
      }
    }
  }

  // Volume 24h / likuiditas — 5 poin
  {
    const s = src("tokenData");
    if (volume24h === null || liquidityUsd === null || liquidityUsd === 0) {
      checks.push(mkCheck("vol-liq", "Liquidity", "Rasio volume 24h / likuiditas", "unknown", unavailablePoints(5), 5, "tidak tersedia", "Volume atau likuiditas tidak tersedia.", s.endpoint, s.fetchedAt));
    } else {
      const ratio = volume24h / liquidityUsd;
      const pts = ratio >= 0.1 && ratio <= 2 ? 5 : ratio >= 0.01 && ratio <= 10 ? 3 : 1;
      const status = ratio >= 0.1 && ratio <= 2 ? "pass" : ratio < 0.01 ? "fail" : "warning";
      checks.push(mkCheck("vol-liq", "Liquidity", "Rasio volume 24h / likuiditas", status, pts, 5, `${ratio.toFixed(2)}x`, ratio < 0.01 ? "Pool hampir mati — volume jauh di bawah likuiditas." : ratio > 10 ? "Rasio sangat tinggi — kemungkinan wash trading / manipulasi." : "Rasio sehat.", s.endpoint, s.fetchedAt));
    }
  }

  // Umur pool + jumlah pool — 4 poin. v3: umur diukur dari POOL TERTUA
  // (kapan token ini pertama kali punya pasar), bukan pool terbesar —
  // pool terbesar bisa baru berumur 1 jam (kasus SOL/USDC 1 Des 2026).
  {
    const s = src("pools");
    if (poolsList.length === 0 || !oldestPool) {
      checks.push(mkCheck("pool-age", "Liquidity", "Umur & jumlah pool", "unknown", unavailablePoints(4), 4, "tidak tersedia", "Tidak ada data pool.", s.endpoint, s.fetchedAt));
    } else {
      const ageH = oldestAgeH!;
      const pts = ageH >= 24 * 7 && poolsList.length > 1 ? 4 : ageH >= 24 ? 3 : 1;
      const status = ageH >= 24 * 7 ? "pass" : ageH >= 24 ? "warning" : "fail";
      checks.push(mkCheck("pool-age", "Liquidity", "Umur & jumlah pool", status, pts, 4, `${poolsList.length} pool, pool tertua umur ${ageH < 24 ? `${Math.max(1, Math.round(ageH))} jam` : `${(ageH / 24).toFixed(1)} hari`}`, poolsList.length === 1 ? "Hanya 1 pool — single point of failure." : ageH < 24 ? "Pool tertua berumur < 24 jam — sangat baru." : "Pool sudah berumur.", s.endpoint, s.fetchedAt));
      if (ageH < 24 && (topPool?.locked_liquidity_percentage ?? null) === 0) {
        redFlags.push({ severity: "critical", label: "Pool < 24 jam + likuiditas 0% terkunci", detail: "Kombinasi klasik rug-pull." });
      }
    }
  }

  // ================= Holders (20) =================
  const dist = info?.holders?.distribution_percentage ?? null;
  const top10 = dist ? (dist.top_10 ?? dist["top_10"] ?? null) : null;
  const topHoldersList = input.topHolders?.data?.attributes?.holders ?? null;
  const top1 =
    topHoldersList && topHoldersList.length > 0
      ? topHoldersList.map((h) => h.percentage ?? 0).sort((a, b) => b - a)[0]
      : null;

  // Top 10 % supply — 10 poin
  {
    const s = src("info");
    if (top10 === null || top10 === undefined) {
      checks.push(mkCheck("top10", "Holders", "Top 10 holder (% supply)", "unknown", unavailablePoints(10), 10, "tidak tersedia", "Distribusi holder tidak tersedia (data Beta).", s.endpoint, s.fetchedAt));
    } else {
      const pts = top10 < 20 ? 10 : top10 <= 40 ? 6 : top10 <= 50 ? 3 : 0;
      checks.push(mkCheck("top10", "Holders", "Top 10 holder (% supply)", top10 < 20 ? "pass" : top10 <= 40 ? "warning" : "fail", pts, 10, `${top10}%`, top10 > 50 ? "Konsentrasi sangat tinggi — segelintir holder bisa dump." : "Distribusi holder.", s.endpoint, s.fetchedAt));
      if (top10 > 70 && liquidityUsd !== null && liquidityUsd < 50_000) {
        redFlags.push({ severity: "critical", label: "Top 10 > 70% + likuiditas rendah", detail: `Top 10 memegang ${top10}% supply dengan likuiditas $${liquidityUsd.toLocaleString("en-US")}.` });
      }
      if (top1 !== null && top1 > 20) {
        redFlags.push({ severity: "warning", label: "Satu holder > 20% supply", detail: `Holder terbesar memegang ${top1.toFixed(1)}% supply.` });
      }
    }
  }

  // Holder count + tren — 6 poin
  {
    const s = src("info");
    const count = info?.holders?.count ?? null;
    const chart = input.holdersChart?.data?.attributes?.holder_count ?? null;
    let trendPct: number | null = null;
    if (chart && chart.length >= 2) {
      const first = chart[0][1];
      const last = chart[chart.length - 1][1];
      if (first > 0) trendPct = ((last - first) / first) * 100;
    }
    if (count === null) {
      checks.push(mkCheck("holders", "Holders", "Jumlah holder + tren", "unknown", unavailablePoints(6), 6, "tidak tersedia", "Jumlah holder tidak tersedia.", s.endpoint, s.fetchedAt));
    } else {
      let pts = count >= 10_000 ? 4 : count >= 1_000 ? 3 : count >= 100 ? 2 : 1;
      let status: CheckStatus = count >= 1_000 ? "pass" : count >= 100 ? "warning" : "fail";
      let detail = `${count.toLocaleString("en-US")} holder.`;
      if (trendPct !== null) {
        if (trendPct > 0) pts = Math.min(6, pts + 2);
        else if (trendPct < -10) { pts = Math.max(0, pts - 2); status = "warning"; }
        detail += ` Tren 7 hari: ${trendPct >= 0 ? "+" : ""}${trendPct.toFixed(1)}%.`;
      }
      checks.push(mkCheck("holders", "Holders", "Jumlah holder + tren", status, pts, 6, count.toLocaleString("en-US"), detail, s.endpoint, s.fetchedAt));
      if (trendPct !== null && trendPct < -10) {
        redFlags.push({ severity: "warning", label: "Holder count turun > 10% dalam 7 hari", detail: `Tren holder ${trendPct.toFixed(1)}%.` });
      }
    }
  }

  // Top trader PnL ekstrem — 4 poin (data Analyst; bila tidak ada, netral)
  {
    const s = src("topHolders");
    if (!topHoldersList || topHoldersList.length === 0) {
      checks.push(mkCheck("trader", "Holders", "Konsentrasi top holder (detail)", "unknown", established ? establishedUnknownPoints(4) : unavailablePoints(4), 4, "tidak tersedia", "Daftar top holder tidak tersedia di mode ini (butuh Analyst).", s.endpoint, s.fetchedAt));
    } else {
      const maxPct = Math.max(...topHoldersList.map((h) => h.percentage ?? 0));
      const pts = maxPct <= 5 ? 4 : maxPct <= 10 ? 3 : maxPct <= 20 ? 1 : 0;
      checks.push(mkCheck("trader", "Holders", "Konsentrasi top holder (detail)", maxPct <= 5 ? "pass" : maxPct <= 10 ? "warning" : "fail", pts, 4, `terbesar ${maxPct.toFixed(1)}%`, `${topHoldersList.length} holder teratas tercatat.`, s.endpoint, s.fetchedAt));
    }
  }

  // ================= Activity (20) =================
  // Volume & txns 24h — 8 poin
  {
    const s = src("tokenData");
    const txns = attr?.txns?.h24;
    const buys = txns?.buys ?? null;
    const sells = txns?.sells ?? null;
    if (volume24h === null) {
      checks.push(mkCheck("activity", "Activity", "Volume & transaksi 24h", "unknown", unavailablePoints(8), 8, "tidak tersedia", "Volume 24 jam tidak tersedia.", s.endpoint, s.fetchedAt));
    } else {
      let pts = volume24h > 1_000_000 ? 6 : volume24h >= 100_000 ? 5 : volume24h >= 10_000 ? 3 : volume24h > 0 ? 1 : 0;
      let detail = `Volume 24h $${volume24h.toLocaleString("en-US")}.`;
      if (buys !== null && sells !== null && buys + sells > 0) {
        const buyShare = buys / (buys + sells);
        if (buyShare >= 0.4 && buyShare <= 0.6) pts = Math.min(8, pts + 2);
        detail += ` ${buys} buy / ${sells} sell (${(buyShare * 100).toFixed(0)}% buy).`;
      }
      checks.push(mkCheck("activity", "Activity", "Volume & transaksi 24h", volume24h >= 100_000 ? "pass" : volume24h >= 10_000 ? "warning" : "fail", pts, 8, `$${volume24h.toLocaleString("en-US")}`, detail, s.endpoint, s.fetchedAt));
    }
  }

  // Volatilitas 7 hari — 7 poin (dari OHLCV day)
  {
    const s = src("ohlcvDay");
    const list = input.ohlcvDay?.data?.attributes?.ohlcv_list ?? null;
    if (!list || list.length < 2) {
      checks.push(mkCheck("volatility", "Activity", "Volatilitas 7 hari", "unknown", established ? establishedUnknownPoints(7) : unavailablePoints(7), 7, "tidak tersedia", "Data OHLCV 7 hari tidak tersedia (butuh Analyst).", s.endpoint, s.fetchedAt));
    } else {
      const closes = list.map((c) => c[4]);
      const high = Math.max(...closes);
      const last = closes[closes.length - 1];
      const drawdown = high > 0 ? ((last - high) / high) * 100 : 0;
      const pts = drawdown > -20 ? 7 : drawdown > -50 ? 4 : drawdown > -70 ? 2 : 0;
      checks.push(mkCheck("volatility", "Activity", "Volatilitas 7 hari", drawdown > -20 ? "pass" : drawdown > -50 ? "warning" : "fail", pts, 7, `drawdown ${drawdown.toFixed(1)}% dari high 7 hari`, `Harga terakhir ${priceUsd !== null ? `$${priceUsd}` : "—"} vs high 7 hari.`, s.endpoint, s.fetchedAt));
    }
  }

  // Konsistensi (candle kosong) — 5 poin
  {
    const s = src("ohlcvHour");
    const list = input.ohlcvHour?.data?.attributes?.ohlcv_list ?? null;
    if (!list || list.length === 0) {
      checks.push(mkCheck("consistency", "Activity", "Konsistensi perdagangan", "unknown", established ? establishedUnknownPoints(5) : unavailablePoints(5), 5, "tidak tersedia", "Data OHLCV per jam tidak tersedia (butuh Analyst).", s.endpoint, s.fetchedAt));
    } else {
      const empty = list.filter((c) => (c[5] ?? 0) === 0).length;
      const emptyPct = (empty / list.length) * 100;
      const pts = emptyPct < 10 ? 5 : emptyPct < 30 ? 3 : 1;
      checks.push(mkCheck("consistency", "Activity", "Konsistensi perdagangan", emptyPct < 10 ? "pass" : emptyPct < 30 ? "warning" : "fail", pts, 5, `${empty}/${list.length} candle kosong`, emptyPct >= 30 ? "Banyak jam tanpa perdagangan — token sepi." : "Perdagangan relatif konsisten.", s.endpoint, s.fetchedAt));
    }
  }

  // Red flag gabungan: mint + freeze masih aktif + likuiditas rendah.
  // v3: memakai otoritas EFEKTIF (RPC ground truth bila ada) — bila RPC
  // membuktikan otoritas dicabut, flag ini tidak boleh menyala.
  {
    if (mintAuth.state === "active" && freezeAuth.state === "active" && liquidityUsd !== null && liquidityUsd < 10_000) {
      redFlags.push({ severity: "critical", label: "Mint + freeze aktif dengan likuiditas <$10rb", detail: "Pemilik bisa mencetak token dan membekukan holder, likuiditas sangat tipis." });
    }
  }

  // Red flag baru (v3): pool tertua < 24 jam + likuiditas <$10rb.
  // Token yang belum berumur sehari dan likuiditasnya sangat tipis tidak
  // bisa di-diligence — belum ada track record dan exit liquidity nyaris
  // nol. Ini yang menahan token pump.fun segar di AVOID setelah koreksi
  // RPC (otoritasnya memang dicabut, tapi tokennya tetap belum teruji).
  {
    if (oldestAgeH !== null && oldestAgeH < 24 && liquidityUsd !== null && liquidityUsd < 10_000) {
      redFlags.push({ severity: "critical", label: "Pool < 24 jam + likuiditas <$10rb", detail: `Pool tertua baru berumur ${Math.max(1, Math.round(oldestAgeH))} jam dengan likuiditas $${liquidityUsd.toLocaleString("en-US")} — belum ada track record.` });
    }
  }

  // ================= total & verdict =================
  const pillars: PillarScore[] = (["Security", "Liquidity", "Holders", "Activity"] as PillarName[]).map((name) => {
    const cs = checks.filter((c) => c.pillar === name);
    return { name, points: cs.reduce((a, c) => a + c.points, 0), maxPoints: cs.reduce((a, c) => a + c.maxPoints, 0) };
  });
  const score = pillars.reduce((a, p) => a + p.points, 0);
  const hasCritical = redFlags.some((f) => f.severity === "critical");
  const hasWarning = redFlags.some((f) => f.severity === "warning");

  let verdict: Verdict;
  if (hasCritical) verdict = "AVOID";
  else if (score >= 70) verdict = hasWarning ? "CAUTION" : "SAFE";
  else if (score >= 45) verdict = "CAUTION";
  else verdict = "AVOID";

  return { verdict, score, pillars, checks, redFlags };
}

// Apakah input punya data sama sekali? Dipakai API route untuk INSUFFICIENT_DATA.
export function hasAnyData(input: ScoringInput): boolean {
  return Boolean(
    input.price ||
      input.tokenData ||
      input.info ||
      (input.pools?.data && input.pools.data.length > 0),
  );
}
