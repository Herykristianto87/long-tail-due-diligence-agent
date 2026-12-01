import { describe, expect, it } from "vitest";
import { hasAnyData, scoreToken, type ScoringInput } from "../src/lib/scoring";

function baseInput(overrides: Partial<ScoringInput> = {}): ScoringInput {
  return {
    price: { SOL: { usd: 200, usd_24h_change: 2, usd_24h_vol: 5_000_000, total_reserve_in_usd: 2_000_000 } },
    tokenData: {
      data: {
        attributes: {
          name: "Wrapped SOL",
          symbol: "SOL",
          price_usd: "200",
          fdv_usd: "100000000000",
          market_cap_usd: "95000000000",
          reserve_in_usd: "2000000",
          volume_usd: { h24: "5000000", h1: "200000" },
          txns: { h24: { buys: 50000, sells: 48000 } },
        },
      },
    },
    info: {
      data: {
        attributes: {
          name: "Wrapped SOL",
          symbol: "SOL",
          gt_score: 95,
          gt_verified: true,
          mint_authority: null,
          freeze_authority: null,
          is_honeypot: "no",
          holders: { count: 500000, distribution_percentage: { top_10: 12, "11_20": 5, "21_40": 4, rest: 79 } },
        },
      },
    },
    pools: {
      data: [
        {
          id: "pool1",
          attributes: {
            name: "SOL / USDC",
            dex: "Raydium",
            reserve_in_usd: "2000000",
            volume_usd: { h24: "5000000" },
            pool_created_at: "2021-01-01T00:00:00Z",
            locked_liquidity_percentage: 90,
          },
        },
        {
          id: "pool2",
          attributes: {
            name: "SOL / USDT",
            dex: "Orca",
            reserve_in_usd: "800000",
            volume_usd: { h24: "1000000" },
            pool_created_at: "2022-01-01T00:00:00Z",
            locked_liquidity_percentage: 85,
          },
        },
      ],
    },
    ohlcvDay: {
      data: { attributes: { ohlcv_list: [[1, 190, 205, 188, 200, 1000], [2, 200, 210, 195, 202, 1200]] } },
    },
    ohlcvHour: {
      data: { attributes: { ohlcv_list: [[1, 200, 201, 199, 200, 100], [2, 200, 202, 199, 201, 110]] } },
    },
    topHolders: {
      data: {
        attributes: {
          holders: [
            { address: "a1", amount: 1000, percentage: 3 },
            { address: "a2", amount: 800, percentage: 2 },
          ],
        },
      },
    },
    holdersChart: { data: { attributes: { holder_count: [[1, 400000], [2, 500000]] } } },
    sources: {
      info: { endpoint: "GET /info", fetchedAt: "2026-12-01T00:00:00Z", status: "ok" },
      pools: { endpoint: "GET /pools", fetchedAt: "2026-12-01T00:00:00Z", status: "ok" },
      tokenData: { endpoint: "GET /tokens", fetchedAt: "2026-12-01T00:00:00Z", status: "ok" },
      ohlcvDay: { endpoint: "GET /ohlcv/day", fetchedAt: "2026-12-01T00:00:00Z", status: "ok" },
      ohlcvHour: { endpoint: "GET /ohlcv/hour", fetchedAt: "2026-12-01T00:00:00Z", status: "ok" },
      topHolders: { endpoint: "GET /top_holders", fetchedAt: "2026-12-01T00:00:00Z", status: "ok" },
    },
    ...overrides,
  };
}

describe("rubrik scoring", () => {
  it("token sehat (SOL-like) => SAFE dengan skor >= 70", () => {
    const r = scoreToken(baseInput());
    expect(r.verdict).toBe("SAFE");
    expect(r.score).toBeGreaterThanOrEqual(70);
    expect(r.score).toBeLessThanOrEqual(100);
    expect(r.pillars.find((p) => p.name === "Security")!.maxPoints).toBe(35);
    expect(r.pillars.find((p) => p.name === "Liquidity")!.maxPoints).toBe(25);
    expect(r.pillars.find((p) => p.name === "Holders")!.maxPoints).toBe(20);
    expect(r.pillars.find((p) => p.name === "Activity")!.maxPoints).toBe(20);
  });

  it("honeypot = yes => AVOID (red flag kritis mengalahkan skor)", () => {
    const input = baseInput();
    input.info = { data: { attributes: { ...input.info!.data!.attributes!, is_honeypot: "yes" } } };
    const r = scoreToken(input);
    expect(r.verdict).toBe("AVOID");
    expect(r.redFlags.some((f) => f.severity === "critical")).toBe(true);
  });

  it("honeypot unknown => 0 poin check itu + label, bukan dianggap aman", () => {
    const input = baseInput();
    input.info = { data: { attributes: { ...input.info!.data!.attributes!, is_honeypot: "unknown" } } };
    const r = scoreToken(input);
    const check = r.checks.find((c) => c.id === "honeypot")!;
    expect(check.points).toBe(0);
    expect(check.status).toBe("unknown");
    expect(check.rawValue).toBe("unknown");
  });

  it("top 10 > 70% + likuiditas rendah => AVOID kritis", () => {
    const input = baseInput();
    input.info = {
      data: {
        attributes: {
          ...input.info!.data!.attributes!,
          holders: { count: 50, distribution_percentage: { top_10: 80, rest: 20 } },
        },
      },
    };
    input.pools = {
      data: [
        {
          id: "p1",
          attributes: { name: "X / SOL", dex: "PumpSwap", reserve_in_usd: "4000", volume_usd: { h24: "100" }, pool_created_at: new Date().toISOString(), locked_liquidity_percentage: 0 },
        },
      ],
    };
    const r = scoreToken(input);
    expect(r.verdict).toBe("AVOID");
    expect(r.redFlags.some((f) => f.severity === "critical")).toBe(true);
  });

  it("mint + freeze aktif + likuiditas < $10rb => AVOID kritis", () => {
    const input = baseInput();
    input.info = {
      data: {
        attributes: {
          ...input.info!.data!.attributes!,
          mint_authority: "SomeOwner111111111111111111111111111111",
          freeze_authority: "SomeOwner111111111111111111111111111111",
        },
      },
    };
    input.pools = {
      data: [
        {
          id: "p1",
          attributes: { name: "X / SOL", dex: "PumpSwap", reserve_in_usd: "5000", volume_usd: { h24: "100" }, pool_created_at: "2026-01-01T00:00:00Z", locked_liquidity_percentage: 10 },
        },
      ],
    };
    const r = scoreToken(input);
    expect(r.verdict).toBe("AVOID");
  });

  it("token tanpa data sama sekali => hasAnyData false", () => {
    const input = baseInput({ price: null, tokenData: null, info: null, pools: null, ohlcvDay: null, ohlcvHour: null, topHolders: null, holdersChart: null });
    expect(hasAnyData(input)).toBe(false);
  });

  it("skor total tidak pernah di luar 0-100", () => {
    const r = scoreToken(baseInput());
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
  });
});
