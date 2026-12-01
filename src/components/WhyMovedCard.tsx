"use client";

import { useEffect, useState } from "react";
import type { MoveExplanation } from "@/lib/explain";

interface ExplainResponse {
  explanation: MoveExplanation;
  windowLabel?: "1 jam" | "24 jam";
  after: { priceUsd: number | null; priceChange1hPct: number | null };
  missing: string[];
  fetchedAt: string;
  error?: string;
}

const CONF_STYLE: Record<string, string> = {
  Tinggi: "bg-green-100 text-green-800",
  Sedang: "bg-amber-100 text-amber-800",
  Rendah: "bg-slate-100 text-slate-600",
};

export default function WhyMovedCard({ address }: { address: string }) {
  const [data, setData] = useState<ExplainResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    fetch("/api/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address }),
    })
      .then(async (res) => {
        const json = (await res.json()) as ExplainResponse;
        if (cancelled) return;
        if (!res.ok) {
          setError(json.error ?? "Gagal memuat penjelasan pergerakan.");
          setLoading(false);
          return;
        }
        setData(json);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError("Tidak bisa menghubungi server penjelasan. Periksa koneksi, lalu coba lagi.");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [address, attempt]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="text-lg font-bold text-slate-900">Why did it move?</h3>
      <p className="mt-1 text-sm text-slate-600">
        Penjelasan pergerakan tajam — hanya dari data CoinGecko (harga, volume, likuiditas, holder, SOL sebagai
        benchmark). Tidak memakai berita atau media sosial.
      </p>

      {loading ? (
        <div className="mt-4 space-y-2" aria-label="Memuat penjelasan pergerakan">
          <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-full animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200" />
        </div>
      ) : error ? (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
          <p className="font-bold text-red-800">Penjelasan tidak bisa dimuat</p>
          <p className="mt-1 text-sm text-red-700">{error}</p>
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className="mt-3 rounded-lg bg-red-700 px-4 py-2 text-sm font-bold text-white hover:bg-red-600"
          >
            Coba lagi
          </button>
        </div>
      ) : data ? (
        <div className="mt-4">
          {!data.explanation.triggered ? (
            <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
              <p className="font-semibold text-slate-900">Tidak ada pergerakan tajam</p>
              <p className="mt-1">{data.explanation.summary}</p>
              <p className="mt-1 text-slate-600">
                Perubahan harga {data.windowLabel ?? "1 jam"}:{" "}
                {data.after.priceChange1hPct !== null
                  ? `${data.after.priceChange1hPct >= 0 ? "+" : ""}${data.after.priceChange1hPct.toFixed(2)}%`
                  : "tidak tersedia"}
              </p>
            </div>
          ) : (
            <>
              <p className="rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">
                {data.explanation.triggerReason}
              </p>
              <ul className="mt-3 space-y-3">
                {data.explanation.bullets.map((b, i) => (
                  <li key={i} className="rounded-xl border border-slate-200 p-3 text-sm">
                    <p className="text-slate-800">{b.text}</p>
                    <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className={`rounded-full px-2 py-0.5 font-semibold ${CONF_STYLE[b.confidence] ?? ""}`}>
                        Confidence: {b.confidence}
                      </span>
                      <span>Sumber: {b.source}</span>
                    </p>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-slate-600">{data.explanation.summary}</p>
            </>
          )}
          {data.missing.length > 0 ? (
            <p className="mt-3 text-xs text-amber-700">
              Data yang tidak tersedia saat penjelasan dibuat: {data.missing.join(", ")} — bullet terkait dilewati,
              bukan dikarang.
            </p>
          ) : null}
          <p className="mt-3 text-xs text-slate-500">
            Diambil {data.fetchedAt} · Data by CoinGecko API · Bukan saran investasi.
          </p>
        </div>
      ) : null}
    </div>
  );
}
