"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  applyLatest,
  changeSinceAdded,
  loadWatchlist,
  removeWatchItem,
  saveWatchlist,
  WATCHLIST_MAX,
  type LatestPrice,
  type WatchItem,
} from "@/lib/watchlist";
import { EXAMPLE_TOKENS } from "@/data/examples";

const POLL_MS = 60_000;

function fmtUsd(n: number | null): string {
  if (n === null || n === undefined) return "—";
  return `$${n.toLocaleString("en-US", { maximumFractionDigits: 6 })}`;
}

export default function WatchlistPage() {
  const [items, setItems] = useState<WatchItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [polling, setPolling] = useState(false);
  const [lastPollAt, setLastPollAt] = useState<string | null>(null);
  const itemsRef = useRef<WatchItem[]>([]);
  itemsRef.current = items;

  const poll = useCallback(async (current: WatchItem[]) => {
    if (current.length === 0) return;
    setPolling(true);
    try {
      const res = await fetch(
        `/api/price?addresses=${encodeURIComponent(current.map((x) => x.address).join(","))}`,
      );
      const json = (await res.json()) as {
        prices?: Record<string, LatestPrice>;
        status?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? "Polling harga gagal.");
        return;
      }
      if (json.status !== "ok" || !json.prices || Object.keys(json.prices).length === 0) {
        setError(
          "Harga tidak tersedia dari CoinGecko saat ini (butuh API key / plan). Watchlist tetap tersimpan; polling dicoba lagi 60 detik.",
        );
        return;
      }
      const at = new Date().toISOString();
      const next = current.map((item) => {
        const latest = json.prices![item.address] ?? json.prices![item.address.toLowerCase()];
        if (!latest || latest.usd === undefined) return item;
        return applyLatest(item, latest, at);
      });
      setItems(next);
      saveWatchlist(next);
      setLastPollAt(at);
      setError("");
    } catch {
      setError("Tidak bisa menghubungi server polling. Watchlist tetap tersimpan; polling dicoba lagi 60 detik.");
    } finally {
      setPolling(false);
    }
  }, []);

  useEffect(() => {
    const stored = loadWatchlist();
    setItems(stored);
    setLoaded(true);
    if (stored.length > 0) void poll(stored);
    const id = setInterval(() => void poll(itemsRef.current), POLL_MS);
    return () => clearInterval(id);
  }, [poll]);

  function handleRemove(address: string) {
    const next = removeWatchItem(items, address);
    setItems(next);
    saveWatchlist(next);
  }

  const totalAlerts = items.reduce((a, x) => a + x.alerts.length, 0);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Watchlist — Monitor Token</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Pantau token yang kamu simpan. Harga dicek ulang tiap 60 detik dari CoinGecko API. Alert muncul saat harga
            berubah ±10% atau likuiditas turun &gt;20% <strong>sejak token ditambahkan</strong> — bukan dalam 1 jam
            (jendela 1 jam butuh snapshot server berkala, belum ada di v2).
          </p>
        </div>
        <Link href="/" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-700">
          + Analisis token baru
        </Link>
      </div>

      <p className="mt-3 text-sm text-slate-600">
        {items.length}/{WATCHLIST_MAX} token ·{" "}
        {lastPollAt ? `Terakhir diperbarui ${new Date(lastPollAt).toLocaleTimeString("id-ID")} · ` : ""}
        {polling ? "Memeriksa harga…" : "Polling tiap 60 detik saat halaman ini terbuka"} ·{" "}
        {totalAlerts > 0 ? `${totalAlerts} alert aktif` : "Tidak ada alert aktif"}
      </p>

      {error ? (
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <p className="font-bold text-amber-800">Polling harga bermasalah</p>
          <p className="mt-1 text-sm text-amber-700">{error}</p>
          <button
            type="button"
            onClick={() => void poll(items)}
            className="mt-3 rounded-lg bg-amber-700 px-4 py-2 text-sm font-bold text-white hover:bg-amber-600"
          >
            Coba polling lagi
          </button>
        </div>
      ) : null}

      {!loaded ? (
        <div className="mt-6 space-y-3" aria-label="Memuat watchlist">
          <div className="h-16 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-16 animate-pulse rounded-2xl bg-slate-200" />
        </div>
      ) : items.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-lg font-bold text-slate-900">Watchlist masih kosong</p>
          <p className="mt-2 text-sm text-slate-600">
            Belum ada token yang dipantau. Buka halaman verdict sebuah token, lalu tekan “Pantau token ini”. Watchlist
            disimpan di browser ini saja (localStorage) — tidak sinkron ke perangkat lain.
          </p>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {EXAMPLE_TOKENS.map((t) => (
              <Link
                key={t.address}
                href={`/token/${t.address}`}
                className="rounded-2xl border border-slate-200 bg-white p-4 hover:border-slate-400"
              >
                <p className="font-bold text-slate-900">
                  {t.label} <span className="text-slate-500">({t.symbol})</span>
                </p>
                <p className="mt-1 text-sm text-slate-600">{t.note}</p>
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {items.map((item) => {
            const chg = changeSinceAdded(item);
            return (
              <div key={item.address} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <Link href={`/token/${item.address}`} className="font-bold text-slate-900 hover:underline">
                      {item.name ?? item.symbol ?? "Token"} {item.symbol ? `(${item.symbol})` : ""}
                    </Link>
                    <p className="break-all font-mono text-xs text-slate-500">{item.address}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Ditambahkan {new Date(item.addedAt).toLocaleString("id-ID")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemove(item.address)}
                    className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50"
                  >
                    Hapus
                  </button>
                </div>

                <div className="mt-4 grid gap-3 text-sm sm:grid-cols-4">
                  <div>
                    <p className="text-slate-500">Harga kini</p>
                    <p className="font-bold">{fmtUsd(item.lastPriceUsd)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Sejak ditambahkan</p>
                    <p className={`font-bold ${chg !== null && Math.abs(chg) >= 10 ? "text-amber-700" : ""}`}>
                      {chg !== null ? `${chg >= 0 ? "+" : ""}${chg.toFixed(1)}%` : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Perubahan 24h</p>
                    <p className="font-bold">
                      {item.lastChange24hPct !== null && item.lastChange24hPct !== undefined
                        ? `${item.lastChange24hPct >= 0 ? "+" : ""}${item.lastChange24hPct.toFixed(2)}%`
                        : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Likuiditas</p>
                    <p className="font-bold">{fmtUsd(item.lastLiquidityUsd)}</p>
                  </div>
                </div>

                {item.alerts.length > 0 ? (
                  <ul className="mt-4 space-y-2">
                    {item.alerts.map((a) => (
                      <li key={a.id} className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                        <span className="font-bold">⚠ Alert · </span>
                        {a.message}{" "}
                        <span className="text-xs text-amber-600">({new Date(a.at).toLocaleTimeString("id-ID")})</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 text-sm text-slate-500">Tidak ada alert untuk token ini.</p>
                )}
              </div>
            );
          })}
          <p className="text-xs text-slate-500">
            Harga &amp; likuiditas: Data by CoinGecko API. Watchlist disimpan lokal di browser ini (localStorage) —
            tidak sinkron antar perangkat. Bukan saran investasi.
          </p>
        </div>
      )}
    </div>
  );
}
