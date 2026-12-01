import { describe, expect, it } from "vitest";
import {
  addWatchItem,
  applyLatest,
  changeSinceAdded,
  computeAlerts,
  removeWatchItem,
  WATCHLIST_MAX,
  type WatchItem,
} from "../src/lib/watchlist";

function item(over: Partial<WatchItem> = {}): WatchItem {
  return {
    address: "So11111111111111111111111111111111111111112",
    name: "SOL",
    symbol: "SOL",
    addedAt: "2026-12-01T00:00:00Z",
    baselinePriceUsd: 100,
    baselineLiquidityUsd: 1_000_000,
    baselineFetchedAt: "2026-12-01T00:00:00Z",
    lastPriceUsd: 100,
    lastChange24hPct: 0,
    lastLiquidityUsd: 1_000_000,
    lastFetchedAt: "2026-12-01T00:00:00Z",
    alerts: [],
    ...over,
  };
}

describe("watchlist", () => {
  it("menolak duplikat dan membatasi maks 10 token", () => {
    const r1 = addWatchItem([], { ...item(), lastPriceUsd: undefined, lastChange24hPct: undefined, lastLiquidityUsd: undefined, lastFetchedAt: undefined, alerts: undefined } as never);
    expect(r1.added).toBe(true);
    const r2 = addWatchItem(r1.items, { ...item(), lastPriceUsd: undefined, lastChange24hPct: undefined, lastLiquidityUsd: undefined, lastFetchedAt: undefined, alerts: undefined } as never);
    expect(r2.added).toBe(false);
    const full = Array.from({ length: WATCHLIST_MAX }, (_, i) =>
      item({ address: `Addr${i}`.padEnd(44, "1") }),
    );
    const r3 = addWatchItem(full, { ...item({ address: "So11111111111111111111111111111111111111199" }), lastPriceUsd: undefined, lastChange24hPct: undefined, lastLiquidityUsd: undefined, lastFetchedAt: undefined, alerts: undefined } as never);
    expect(r3.added).toBe(false);
    expect(r3.reason).toContain("maks 10");
  });

  it("alert harga saat ±10% sejak ditambahkan, tidak saat 5%", () => {
    expect(computeAlerts(item(), { usd: 112 }, "2026-12-01T01:00:00Z")).toHaveLength(1);
    expect(computeAlerts(item(), { usd: 105 }, "2026-12-01T01:00:00Z")).toHaveLength(0);
    expect(computeAlerts(item(), { usd: 89 }, "2026-12-01T01:00:00Z")).toHaveLength(1);
  });

  it("alert likuiditas saat turun >= 20%, tidak saat turun 10%", () => {
    const a = computeAlerts(item(), { usd: 100, total_reserve_in_usd: 750_000 }, "2026-12-01T01:00:00Z");
    expect(a).toHaveLength(1);
    expect(a[0].kind).toBe("liquidity");
    expect(computeAlerts(item(), { usd: 100, total_reserve_in_usd: 900_000 }, "2026-12-01T01:00:00Z")).toHaveLength(0);
  });

  it("tidak mengulang alert yang sama dan menghapusnya saat kondisi membaik", () => {
    const withAlert = item({
      alerts: [{ id: "price-x", kind: "price", message: "x", at: "2026-12-01T00:30:00Z" }],
    });
    expect(computeAlerts(withAlert, { usd: 115 }, "2026-12-01T01:00:00Z")).toHaveLength(0);
    const cleared = applyLatest(withAlert, { usd: 102 }, "2026-12-01T01:00:00Z");
    expect(cleared.alerts).toHaveLength(0);
    expect(cleared.lastPriceUsd).toBe(102);
  });

  it("changeSinceAdded menghitung persen sejak baseline, null bila baseline kosong", () => {
    expect(changeSinceAdded(item({ lastPriceUsd: 110 }))).toBeCloseTo(10);
    expect(changeSinceAdded(item({ baselinePriceUsd: null, lastPriceUsd: 110 }))).toBeNull();
  });

  it("removeWatchItem menghapus alamat yang diminta saja", () => {
    const items = [item(), item({ address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" })];
    const next = removeWatchItem(items, "So11111111111111111111111111111111111111112");
    expect(next).toHaveLength(1);
    expect(next[0].address).toContain("DezX");
  });
});
