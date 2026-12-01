// "Why did it move?" — logika atribusi pergerakan, 100% deterministik.
// Hanya membandingkan angka yang SUDAH diambil dari CoinGecko (snapshot
// sebelum vs sesudah). Tidak pernah mengarang berita, tweet, atau alasan
// eksternal. Bila tidak ada data yang menjelaskan gerakan, katakan begitu.

export interface MoveSnapshot {
  priceUsd: number | null;
  priceChange1hPct: number | null;
  volume1hUsd: number | null;
  volume24hUsd: number | null;
  liquidityUsd: number | null;
  holderCount: number | null;
  top10Pct: number | null;
  solChange1hPct: number | null;
  fetchedAt: string;
  /** Jendela pergerakan yang benar-benar dipakai ("1 jam" bila data h1 ada,
   *  "24 jam" bila fallback ke data h24). Teks bullet memakai label ini —
   *  jangan pernah menulis "1 jam" saat datanya 24 jam. */
  windowLabel?: "1 jam" | "24 jam";
}

export interface MoveExplanation {
  triggered: boolean;
  triggerReason: string | null;
  bullets: { text: string; confidence: "Tinggi" | "Sedang" | "Rendah"; source: string }[];
  summary: string;
}

const fmtUsd = (n: number) =>
  n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(2)} jt` : n >= 1_000 ? `$${(n / 1_000).toFixed(1)} rb` : `$${n.toFixed(2)}`;
const fmtPct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;

export function explainMove(before: MoveSnapshot, after: MoveSnapshot): MoveExplanation {
  const bullets: MoveExplanation["bullets"] = [];
  const window = after.windowLabel ?? before.windowLabel ?? "1 jam";
  const priceMove =
    before.priceUsd && after.priceUsd ? ((after.priceUsd - before.priceUsd) / before.priceUsd) * 100 : null;

  const volumeRatio =
    after.volume1hUsd && after.volume24hUsd
      ? after.volume1hUsd / (after.volume24hUsd / 24)
      : null;

  const triggered =
    (priceMove !== null && Math.abs(priceMove) >= 8) || (volumeRatio !== null && volumeRatio >= 3);

  if (!triggered) {
    return {
      triggered: false,
      triggerReason: null,
      bullets: [],
      summary: `Tidak ada pergerakan tajam yang terdeteksi (ambang: |harga ${window}| >= 8% atau volume 1 jam >= 3x rata-rata).`,
    };
  }

  const triggerReason =
    priceMove !== null && Math.abs(priceMove) >= 8
      ? `Harga bergerak ${fmtPct(priceMove)} dalam ${window}`
      : `Volume 1 jam ${volumeRatio!.toFixed(1)}x rata-rata 24 jam`;

  // 1. Arah vs pasar (benchmark SOL)
  if (priceMove !== null && after.solChange1hPct !== null) {
    const diff = priceMove - after.solChange1hPct;
    if (Math.abs(diff) < 2) {
      bullets.push({
        text: `Token bergerak ${fmtPct(priceMove)} sementara SOL ${fmtPct(after.solChange1hPct)} dalam ${window} yang sama — kemungkinan besar ikut gerak pasar, bukan faktor spesifik token.`,
        confidence: "Sedang",
        source: "CoinGecko /simple/price (SOL) + /onchain/simple/token_price (token)",
      });
    } else {
      bullets.push({
        text: `Token bergerak ${fmtPct(priceMove)} sementara SOL hanya ${fmtPct(after.solChange1hPct)} — token bergerak sendiri, di luar arah pasar.`,
        confidence: "Tinggi",
        source: "CoinGecko /simple/price (SOL) + /onchain/simple/token_price (token)",
      });
    }
  }

  // 2. Volume
  if (volumeRatio !== null) {
    if (volumeRatio >= 3) {
      bullets.push({
        text: `Volume 1 jam ${fmtUsd(after.volume1hUsd!)} (${volumeRatio.toFixed(1)}x rata-rata jam 24 jam terakhir) — lonjakan aktivitas perdagangan menyertai pergerakan harga.`,
        confidence: "Sedang",
        source: "CoinGecko /onchain/networks/solana/tokens/{address} (volume_usd.h24) + OHLCV hour",
      });
    } else {
      bullets.push({
        text: `Volume 1 jam tidak melonjak (${volumeRatio.toFixed(1)}x rata-rata) — pergerakan harga terjadi tanpa lonjakan volume yang jelas.`,
        confidence: "Rendah",
        source: "CoinGecko OHLCV hour",
      });
    }
  }

  // 3. Likuiditas
  if (before.liquidityUsd && after.liquidityUsd) {
    const liqChange = ((after.liquidityUsd - before.liquidityUsd) / before.liquidityUsd) * 100;
    if (Math.abs(liqChange) >= 5) {
      bullets.push({
        text: `Likuiditas pool berubah ${fmtPct(liqChange)} (${fmtUsd(before.liquidityUsd)} → ${fmtUsd(after.liquidityUsd)}) — perubahan reserve menyertai pergerakan harga.`,
        confidence: "Sedang",
        source: "CoinGecko /onchain/simple/token_price (total_reserve_in_usd)",
      });
    }
  }

  // 4. Holder
  if (before.holderCount && after.holderCount) {
    const hc = ((after.holderCount - before.holderCount) / before.holderCount) * 100;
    if (Math.abs(hc) >= 2) {
      bullets.push({
        text: `Jumlah holder berubah ${fmtPct(hc)} (${before.holderCount} → ${after.holderCount}) dalam periode snapshot — ${hc > 0 ? "ada holder baru masuk" : "ada holder keluar"}.`,
        confidence: "Rendah",
        source: "CoinGecko /onchain/networks/solana/tokens/{address}/info (holders.count)",
      });
    }
  }

  if (bullets.length === 0) {
    return {
      triggered: true,
      triggerReason,
      bullets: [
        {
          text: "Penyebab tidak dapat ditentukan dari data CoinGecko — tidak ada perubahan likuiditas/holder/trade besar yang tercatat.",
          confidence: "Rendah",
          source: "CoinGecko (snapshot sebelum vs sesudah)",
        },
      ],
      summary: `${triggerReason}, tetapi tidak ada data CoinGecko yang menjelaskan penyebabnya.`,
    };
  }

  return {
    triggered: true,
    triggerReason,
    bullets,
    summary: `${triggerReason}. ${bullets.length} sinyal dari data CoinGecko tercatat di atas.`,
  };
}
