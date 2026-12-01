"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { EXAMPLE_TOKENS } from "@/data/examples";
import { isValidSolanaAddress } from "@/lib/validate";

export default function Home() {
  const [address, setAddress] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = address.trim();
    if (!isValidSolanaAddress(clean)) {
      setError("Alamat tidak valid — alamat token Solana adalah base58, 32-44 karakter.");
      return;
    }
    router.push(`/token/${clean}`);
  }

  return (
    <div>
      <section className="rounded-2xl bg-slate-900 p-8 text-white">
        <h1 className="text-3xl font-extrabold leading-tight md:text-4xl">
          Paste alamat token Solana.
          <br />
          Dapat verdict dalam hitungan detik.
        </h1>
        <p className="mt-3 max-w-2xl text-slate-300">
          Agent due-diligence mengumpulkan harga, likuiditas, holder, dan security check dari CoinGecko API, lalu
          memberi verdict <strong className="text-white">SAFE / CAUTION / AVOID</strong> dengan skor 0–100 dari rubrik
          terbuka. Setiap angka bisa diklik sampai ke endpoint dan waktu fetch-nya.
        </p>
        <form onSubmit={submit} className="mt-6 flex flex-col gap-3 sm:flex-row">
          <input
            value={address}
            onChange={(e) => {
              setAddress(e.target.value);
              setError("");
            }}
            placeholder="Alamat mint token, mis. So11111111111111111111111111111111111111112"
            className="flex-1 rounded-xl border border-slate-600 bg-slate-800 px-4 py-3 font-mono text-sm text-white placeholder:text-slate-400"
          />
          <button type="submit" className="rounded-xl bg-green-500 px-6 py-3 font-bold text-slate-950 hover:bg-green-400">
            Analisis
          </button>
        </form>
        {error ? <p className="mt-2 text-sm text-red-300">{error}</p> : null}
        <p className="mt-3 text-xs text-slate-400">
          Tanpa login, tanpa wallet. Data by CoinGecko API. Bukan saran investasi.
        </p>
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-bold text-slate-900">Coba contoh siap pakai</h2>
        <p className="mt-1 text-sm text-slate-600">
          Sudah ada token yang dipantau?{" "}
          <a href="/watchlist" className="font-semibold text-slate-900 underline">
            Buka Watchlist →
          </a>{" "}
          (tersimpan lokal di browser ini).
        </p>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {EXAMPLE_TOKENS.map((t) => (
            <button
              key={t.address}
              type="button"
              onClick={() => router.push(`/token/${t.address}`)}
              className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm hover:border-slate-400"
            >
              <p className="font-bold text-slate-900">
                {t.label} <span className="text-slate-500">({t.symbol})</span>
              </p>
              <p className="mt-1 font-mono text-xs break-all text-slate-500">{t.address}</p>
              <p className="mt-2 text-sm text-slate-600">{t.note}</p>
            </button>
          ))}
        </div>
      </section>

      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Cara kerja verdict (rubrik terbuka)</h2>
        <div className="mt-3 grid gap-3 text-sm md:grid-cols-4">
          <div>
            <p className="font-bold">Security · 35</p>
            <p className="text-slate-600">Honeypot, mint/freeze authority, GT Score.</p>
          </div>
          <div>
            <p className="font-bold">Liquidity · 25</p>
            <p className="text-slate-600">Likuiditas pool, locked %, rasio volume, umur pool.</p>
          </div>
          <div>
            <p className="font-bold">Holders · 20</p>
            <p className="text-slate-600">Top 10 % supply, jumlah &amp; tren holder.</p>
          </div>
          <div>
            <p className="font-bold">Activity · 20</p>
            <p className="text-slate-600">Volume, transaksi, volatilitas, konsistensi.</p>
          </div>
        </div>
        <p className="mt-4 text-sm text-slate-600">
          <strong>SAFE</strong> 70–100 tanpa red flag · <strong>CAUTION</strong> 45–69 atau 1 red flag non-kritis ·{" "}
          <strong>AVOID</strong> &lt;45 atau red flag kritis (mis. honeypot = yes, mint+freeze aktif + likuiditas
          &lt;$10rb). Red flag kritis mengalahkan skor.
        </p>
      </section>
    </div>
  );
}
