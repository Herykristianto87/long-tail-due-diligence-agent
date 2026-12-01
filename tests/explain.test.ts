import { describe, expect, it } from "vitest";
import { explainMove, type MoveSnapshot } from "../src/lib/explain";

const base: MoveSnapshot = {
  priceUsd: 100,
  priceChange1hPct: 0,
  volume1hUsd: 10_000,
  volume24hUsd: 240_000,
  liquidityUsd: 500_000,
  holderCount: 1_000,
  top10Pct: 20,
  solChange1hPct: 0,
  fetchedAt: "2026-12-01T00:00:00Z",
};

describe("explainMove", () => {
  it("tidak terpicu bila gerakan < 8% dan volume normal", () => {
    const r = explainMove(base, { ...base, priceUsd: 102 });
    expect(r.triggered).toBe(false);
    expect(r.bullets).toEqual([]);
  });

  it("terpicu saat harga +12% dan memberi bullet arah vs SOL + volume", () => {
    const r = explainMove(base, {
      ...base,
      priceUsd: 112,
      volume1hUsd: 40_000,
      solChange1hPct: 1,
    });
    expect(r.triggered).toBe(true);
    expect(r.triggerReason).toContain("12.0%");
    expect(r.bullets.length).toBeGreaterThanOrEqual(2);
    // Tidak ada klaim berita/sosial di bullet mana pun
    for (const b of r.bullets) {
      expect(b.text.toLowerCase()).not.toContain("tweet");
      expect(b.text.toLowerCase()).not.toContain("berita");
    }
  });

  it("menulis 'tidak dapat ditentukan' bila terpicu tapi tidak ada data penjelas", () => {
    const before: MoveSnapshot = { ...base, priceUsd: 100, volume1hUsd: null, liquidityUsd: null, holderCount: null };
    const after: MoveSnapshot = {
      ...base,
      priceUsd: 110,
      volume1hUsd: null,
      volume24hUsd: null,
      liquidityUsd: null,
      holderCount: null,
      solChange1hPct: null,
    };
    const r = explainMove(before, after);
    expect(r.triggered).toBe(true);
    expect(r.bullets[0].text).toContain("tidak dapat ditentukan");
  });

  it("terpicu oleh lonjakan volume 3x walau harga nyaris diam", () => {
    const r = explainMove(base, { ...base, priceUsd: 101, volume1hUsd: 35_000 });
    expect(r.triggered).toBe(true);
    expect(r.triggerReason).toContain("3.5x");
  });

  it("token ikut pasar bila selisih dengan SOL < 2 poin", () => {
    const r = explainMove(base, { ...base, priceUsd: 109, solChange1hPct: 8.5 });
    expect(r.triggered).toBe(true);
    expect(r.bullets.some((b) => b.text.includes("ikut gerak pasar"))).toBe(true);
  });

  it("jendela 24 jam: teks memakai '24 jam', bukan '1 jam'", () => {
    const before24: MoveSnapshot = { ...base, priceUsd: 100, windowLabel: "24 jam" };
    const after24: MoveSnapshot = { ...base, priceUsd: 112, solChange1hPct: 4, windowLabel: "24 jam" };
    const r = explainMove(before24, after24);
    expect(r.triggered).toBe(true);
    expect(r.triggerReason).toContain("dalam 24 jam");
    expect(r.triggerReason).not.toContain("1 jam");
  });
});
