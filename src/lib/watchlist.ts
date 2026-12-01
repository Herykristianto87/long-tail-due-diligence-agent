// Watchlist v2 — client-side, localStorage saja (tidak sinkron antar perangkat).
// Snapshot baseline diambil saat token ditambahkan; alert membandingkan harga /
// likuiditas TERKINI dengan baseline itu. Ini ditulis jujur di UI: "sejak
// ditambahkan", BUKAN "dalam 1 jam" — jendela 1 jam butuh snapshot server
// berkala yang belum ada di v2. Jangan pernah mengarang angka pergerakan.

export interface WatchAlert {
  id: string;
  kind: "price" | "liquidity";
  message: string;
  at: string; // ISO
}

export interface WatchItem {
  address: string;
  name: string | null;
  symbol: string | null;
  addedAt: string; // ISO
  baselinePriceUsd: number | null;
  baselineLiquidityUsd: number | null;
  baselineFetchedAt: string | null;
  lastPriceUsd: number | null;
  lastChange24hPct: number | null;
  lastLiquidityUsd: number | null;
  lastFetchedAt: string | null;
  alerts: WatchAlert[];
}

export const WATCHLIST_KEY = "dd-agent-watchlist-v1";
export const WATCHLIST_MAX = 10;

export function loadWatchlist(): WatchItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(WATCHLIST_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is WatchItem => typeof x === "object" && x !== null && typeof (x as WatchItem).address === "string",
    );
  } catch {
    return [];
  }
}

export function saveWatchlist(items: WatchItem[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(WATCHLIST_KEY, JSON.stringify(items));
  } catch {
    // storage penuh / mode privat — watchlist tetap jalan di memori sesi ini
  }
}

export function isWatched(items: WatchItem[], address: string): boolean {
  return items.some((x) => x.address.toLowerCase() === address.toLowerCase());
}

/** Tambah token; kembalikan { items, added, reason } — maks 10, tanpa duplikat. */
export function addWatchItem(
  items: WatchItem[],
  item: Omit<WatchItem, "lastPriceUsd" | "lastChange24hPct" | "lastLiquidityUsd" | "lastFetchedAt" | "alerts">,
): { items: WatchItem[]; added: boolean; reason: string | null } {
  if (isWatched(items, item.address)) return { items, added: false, reason: "Token sudah ada di watchlist." };
  if (items.length >= WATCHLIST_MAX) {
    return { items, added: false, reason: `Watchlist penuh (maks ${WATCHLIST_MAX} token). Hapus satu dulu.` };
  }
  const full: WatchItem = {
    ...item,
    lastPriceUsd: item.baselinePriceUsd,
    lastChange24hPct: null,
    lastLiquidityUsd: item.baselineLiquidityUsd,
    lastFetchedAt: item.baselineFetchedAt,
    alerts: [],
  };
  return { items: [...items, full], added: true, reason: null };
}

export function removeWatchItem(items: WatchItem[], address: string): WatchItem[] {
  return items.filter((x) => x.address.toLowerCase() !== address.toLowerCase());
}

export interface LatestPrice {
  usd?: number;
  usd_24h_change?: number;
  total_reserve_in_usd?: number;
}

/**
 * Hitung alert baru dari baseline vs harga terkini. Murni (tanpa I/O) — bisa
 * di-unit-test. Alert hanya dibuat sekali per jenis sampai kondisi membaik
 * (harga kembali ke dalam ±10% / likuiditas pulih), supaya tidak spam.
 */
export function computeAlerts(item: WatchItem, latest: LatestPrice, nowIso: string): WatchAlert[] {
  const alerts: WatchAlert[] = [];
  const hasPriceAlert = item.alerts.some((a) => a.kind === "price");
  const hasLiqAlert = item.alerts.some((a) => a.kind === "liquidity");

  if (item.baselinePriceUsd && latest.usd) {
    const change = ((latest.usd - item.baselinePriceUsd) / item.baselinePriceUsd) * 100;
    if (Math.abs(change) >= 10 && !hasPriceAlert) {
      alerts.push({
        id: `price-${nowIso}`,
        kind: "price",
        message: `Harga ${change >= 0 ? "naik" : "turun"} ${Math.abs(change).toFixed(1)}% sejak ditambahkan ($${item.baselinePriceUsd.toLocaleString("en-US", { maximumFractionDigits: 6 })} → $${latest.usd.toLocaleString("en-US", { maximumFractionDigits: 6 })}).`,
        at: nowIso,
      });
    }
  }
  if (item.baselineLiquidityUsd && latest.total_reserve_in_usd) {
    const drop =
      ((item.baselineLiquidityUsd - latest.total_reserve_in_usd) / item.baselineLiquidityUsd) * 100;
    if (drop >= 20 && !hasLiqAlert) {
      alerts.push({
        id: `liq-${nowIso}`,
        kind: "liquidity",
        message: `Likuiditas turun ${drop.toFixed(1)}% sejak ditambahkan ($${item.baselineLiquidityUsd.toLocaleString("en-US")} → $${latest.total_reserve_in_usd.toLocaleString("en-US")}).`,
        at: nowIso,
      });
    }
  }
  return alerts;
}

/** Gabungkan harga polling ke item; hapus alert yang kondisinya sudah membaik. */
export function applyLatest(item: WatchItem, latest: LatestPrice, fetchedAt: string): WatchItem {
  const next: WatchItem = {
    ...item,
    lastPriceUsd: latest.usd ?? item.lastPriceUsd,
    lastChange24hPct: latest.usd_24h_change ?? item.lastChange24hPct,
    lastLiquidityUsd: latest.total_reserve_in_usd ?? item.lastLiquidityUsd,
    lastFetchedAt: fetchedAt,
  };
  next.alerts = [...item.alerts, ...computeAlerts(item, latest, fetchedAt)];
  // Bersihkan alert yang sudah tidak berlaku (harga kembali < 10% dari baseline).
  if (next.baselinePriceUsd && latest.usd) {
    const change = Math.abs(((latest.usd - next.baselinePriceUsd) / next.baselinePriceUsd) * 100);
    if (change < 10) next.alerts = next.alerts.filter((a) => a.kind !== "price");
  }
  if (next.baselineLiquidityUsd && latest.total_reserve_in_usd) {
    const drop = ((next.baselineLiquidityUsd - latest.total_reserve_in_usd) / next.baselineLiquidityUsd) * 100;
    if (drop < 20) next.alerts = next.alerts.filter((a) => a.kind !== "liquidity");
  }
  return next;
}

export function changeSinceAdded(item: WatchItem): number | null {
  if (item.baselinePriceUsd && item.lastPriceUsd) {
    return ((item.lastPriceUsd - item.baselinePriceUsd) / item.baselinePriceUsd) * 100;
  }
  return null;
}
