"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import VerdictCard from "@/components/VerdictCard";
import PillarCard from "@/components/PillarCard";
import CheckRow from "@/components/CheckRow";
import PriceChart from "@/components/PriceChart";
import HoldersPanel from "@/components/HoldersPanel";
import WhyMovedCard from "@/components/WhyMovedCard";
import { EXAMPLE_TOKENS } from "@/data/examples";
import { addWatchItem, isWatched, loadWatchlist, saveWatchlist } from "@/lib/watchlist";
import type { Check, PillarName, PillarScore, RedFlag, Verdict } from "@/lib/scoring";

interface Candle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

interface Analysis {
  address: string;
  name: string | null;
  symbol: string | null;
  priceUsd: number | null;
  priceChange24hPct: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  volume24hUsd: number | null;
  verdict: Verdict;
  score: number | null;
  pillars: PillarScore[];
  checks: Check[];
  redFlags: RedFlag[];
  pools: { name: string | null; dex: string | null; reserveUsd: number | null; volume24hUsd: number | null; createdAt: string | null; lockedLiquidityPct: number | null }[];
  ohlcvDay: Candle[];
  ohlcvHour: Candle[];
  topHolders: { address: string | null; amount: number | null; percentage: number | null; valueUsd: number | null }[];
  holderCount: number | null;
  holderDistribution: Record<string, number | null> | null;
  holdersChart: { t: number; n: number }[];
  gtScore: number | null;
  gtVerified: boolean | null;
  degraded: string[];
  sources: Record<string, { endpoint: string; fetchedAt: string; status: string; error?: string }>;
  fetchedAt: string;
  message?: string;
}

const PILLARS: PillarName[] = ["Security", "Liquidity", "Holders", "Activity"];

export default function TokenPage() {
  const params = useParams();
  const router = useRouter();
  const address = decodeURIComponent(String(params.address ?? ""));
  const [data, setData] = useState<Analysis | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [watched, setWatched] = useState(false);
  const [watchMsg, setWatchMsg] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    setData(null);
    fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address }),
    })
      .then(async (res) => {
        const json = (await res.json()) as Analysis & { error?: string };
        if (cancelled) return;
        if (!res.ok) {
          setError(json.error ?? "Gagal menganalisis token.");
          setLoading(false);
          return;
        }
        setData(json);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError("Tidak bisa menghubungi server analisis. Coba lagi.");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [address, attempt]);

  useEffect(() => {
    setWatched(isWatched(loadWatchlist(), address));
  }, [address, data]);

  function handleWatch() {
    if (!data) return;
    const stored = loadWatchlist();
    const topPool = data.pools[0];
    const res = addWatchItem(stored, {
      address: data.address,
      name: data.name,
      symbol: data.symbol,
      addedAt: new Date().toISOString(),
      baselinePriceUsd: data.priceUsd,
      baselineLiquidityUsd: topPool?.reserveUsd ?? null,
      baselineFetchedAt: data.fetchedAt,
    });
    if (res.added) {
      saveWatchlist(res.items);
      setWatched(true);
      setWatchMsg("Ditambahkan ke watchlist — pantau di halaman Watchlist.");
    } else {
      setWatchMsg(res.reason ?? "Gagal menambahkan.");
    }
  }

  return (
    <div>
      <button type="button" onClick={() => router.push("/")} className="text-sm font-semibold text-slate-600 hover:text-slate-900">
        ← Kembali &amp; analisis token lain
      </button>
      <p className="mt-3 break-all font-mono text-sm text-slate-500">{address}</p>

      {loading ? (
        <div className="mt-6 space-y-4" aria-label="Memuat analisis token">
          <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />
          <div className="grid gap-4 md:grid-cols-4">
            <div className="h-20 animate-pulse rounded-2xl bg-slate-200" />
            <div className="h-20 animate-pulse rounded-2xl bg-slate-200" />
            <div className="h-20 animate-pulse rounded-2xl bg-slate-200" />
            <div className="h-20 animate-pulse rounded-2xl bg-slate-200" />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="h-40 animate-pulse rounded-2xl bg-slate-200" />
            <div className="h-40 animate-pulse rounded-2xl bg-slate-200" />
          </div>
          <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />
          <p className="text-sm text-slate-600">Mengambil data dari CoinGecko API… (maks ~8 detik per endpoint)</p>
        </div>
      ) : error ? (
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-6">
          <p className="font-bold text-red-800">Analisis gagal</p>
          <p className="mt-1 text-sm text-red-700">{error}</p>
          <p className="mt-2 text-sm text-red-700">
            Kemungkinan penyebab: alamat bukan token Solana, CoinGecko sedang down, atau API key belum diset. Tidak ada
            skor yang ditampilkan — skor palsu tidak pernah dibuat.
          </p>
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className="mt-4 rounded-xl bg-red-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-red-600"
          >
            Coba lagi
          </button>
        </div>
      ) : data ? (
        <div className="mt-6 space-y-6">
          {data.verdict === "INSUFFICIENT_DATA" ? (
            <div className="rounded-2xl border border-slate-300 bg-white p-6 shadow-sm">
              <p className="text-xl font-bold text-slate-900">Data tidak cukup</p>
              <p className="mt-2 text-sm text-slate-600">{data.message}</p>
              <p className="mt-2 text-sm text-slate-600">
                Ini bukan error aplikasi — CoinGecko memang belum punya data untuk alamat ini. Coba token contoh yang
                sudah pasti ada datanya:
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {EXAMPLE_TOKENS.map((t) => (
                  <button
                    key={t.address}
                    type="button"
                    onClick={() => router.push(`/token/${t.address}`)}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 hover:border-slate-500"
                  >
                    {t.label} ({t.symbol})
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setAttempt((n) => n + 1)}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-700"
                >
                  Coba lagi alamat ini
                </button>
              </div>
              <p className="mt-3 text-xs text-slate-500">Data by CoinGecko API.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleWatch}
                  disabled={watched}
                  className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-700 disabled:cursor-default disabled:bg-slate-400"
                >
                  {watched ? "✓ Sudah di watchlist" : "+ Pantau token ini"}
                </button>
                {watched ? (
                  <button
                    type="button"
                    onClick={() => router.push("/watchlist")}
                    className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-bold text-slate-800 hover:border-slate-500"
                  >
                    Lihat Watchlist →
                  </button>
                ) : null}
                {watchMsg ? <p className="text-sm text-slate-600">{watchMsg}</p> : null}
              </div>

              <VerdictCard
                verdict={data.verdict}
                score={data.score}
                pillars={data.pillars}
                redFlags={data.redFlags}
                name={data.name}
                symbol={data.symbol}
                priceUsd={data.priceUsd}
                priceChange24hPct={data.priceChange24hPct}
              />

              <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm shadow-sm md:grid-cols-4">
                <div>
                  <p className="text-slate-500">Market cap</p>
                  <p className="font-bold">{data.marketCapUsd !== null ? `$${data.marketCapUsd.toLocaleString("en-US")}` : "—"}</p>
                </div>
                <div>
                  <p className="text-slate-500">FDV</p>
                  <p className="font-bold">{data.fdvUsd !== null ? `$${data.fdvUsd.toLocaleString("en-US")}` : "—"}</p>
                </div>
                <div>
                  <p className="text-slate-500">Volume 24h</p>
                  <p className="font-bold">{data.volume24hUsd !== null ? `$${data.volume24hUsd.toLocaleString("en-US")}` : "—"}</p>
                </div>
                <div>
                  <p className="text-slate-500">GT Score</p>
                  <p className="font-bold">
                    {data.gtScore !== null ? `${data.gtScore}/100${data.gtVerified ? " ✓ terverifikasi" : ""}` : "—"}
                  </p>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {PILLARS.map((name) => {
                  const p = data.pillars.find((x) => x.name === name);
                  if (!p) return null;
                  return (
                    <PillarCard
                      key={name}
                      name={name}
                      points={p.points}
                      maxPoints={p.maxPoints}
                      checks={data.checks.filter((c) => c.pillar === name)}
                    />
                  );
                })}
              </div>

              <PriceChart candles={data.ohlcvDay} title="Grafik harga — 7 hari (OHLCV harian)" />
              <PriceChart candles={data.ohlcvHour} title="Grafik harga — 24 jam terakhir (OHLCV per jam)" />

              <HoldersPanel
                holderCount={data.holderCount}
                distribution={data.holderDistribution}
                topHolders={data.topHolders}
                holdersChart={data.holdersChart}
              />

              <WhyMovedCard address={data.address} />

              {data.pools.length > 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h3 className="text-lg font-bold text-slate-900">Pool teratas</h3>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-slate-500">
                          <th className="py-1 pr-2">Pool</th>
                          <th className="py-1 pr-2">DEX</th>
                          <th className="py-1 pr-2 text-right">Likuiditas</th>
                          <th className="py-1 pr-2 text-right">Vol 24h</th>
                          <th className="py-1 text-right">Locked</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.pools.map((p, i) => (
                          <tr key={i} className="border-t border-slate-100">
                            <td className="py-1 pr-2">{p.name ?? "—"}</td>
                            <td className="py-1 pr-2">{p.dex ?? "—"}</td>
                            <td className="py-1 pr-2 text-right">{p.reserveUsd !== null ? `$${p.reserveUsd.toLocaleString("en-US")}` : "—"}</td>
                            <td className="py-1 pr-2 text-right">{p.volume24hUsd !== null ? `$${p.volume24hUsd.toLocaleString("en-US")}` : "—"}</td>
                            <td className="py-1 text-right">{p.lockedLiquidityPct !== null ? `${p.lockedLiquidityPct}%` : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">Data by CoinGecko API.</p>
                </div>
              ) : null}

              <div>
                <h3 className="text-lg font-bold text-slate-900">Semua check — klik untuk sumber &amp; nilai mentah</h3>
                <div className="mt-3 space-y-2">
                  {data.checks.map((c) => (
                    <CheckRow key={c.id} check={c} />
                  ))}
                </div>
              </div>

              {data.degraded.length > 0 ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
                  <p className="font-bold text-amber-800">Data yang degrade (mode Demo / plan terbatas)</p>
                  <ul className="mt-1 list-disc pl-5 text-sm text-amber-700">
                    {data.degraded.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                  <p className="mt-2 text-sm text-amber-700">
                    Endpoint Analyst (OHLCV, top holders, holders chart) butuh key Analyst. Klaim key gratis hackathon
                    sebelum 12 Des 23:59 UTC, lalu set COINGECKO_API_TYPE=pro.
                  </p>
                </div>
              ) : null}

              <details className="rounded-2xl border border-slate-200 bg-white p-5 text-sm shadow-sm">
                <summary className="cursor-pointer font-bold text-slate-900">Sumber data (endpoint + waktu fetch UTC)</summary>
                <ul className="mt-2 space-y-1 text-slate-600">
                  {Object.entries(data.sources).map(([k, s]) => (
                    <li key={k}>
                      <code className="rounded bg-slate-100 px-1">{s.endpoint}</code> — {s.status} · {s.fetchedAt}
                      {s.error ? ` · ${s.error}` : ""}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-slate-500">Analisis diambil {data.fetchedAt}.</p>
              </details>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
