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
    rpcMint: null,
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

// ---------- v3: RPC on-chain + bukti established ----------

// Fixture USDC-like: semua gerbang established lolos, otoritas aktif
// (Circle), honeypot unknown, endpoint Analyst tidak tersedia (mode Demo).
function establishedInput(overrides: Partial<ScoringInput> = {}): ScoringInput {
  return {
    price: { USDC: { usd: 1.0008, usd_24h_change: 0.01, usd_24h_vol: 563_992_262, total_reserve_in_usd: 8_078_491_991, usd_market_cap: 69_120_464_070 } },
    tokenData: {
      data: {
        attributes: {
          name: "USD Coin",
          symbol: "USDC",
          price_usd: "1.0008",
          fdv_usd: "8409445895",
          market_cap_usd: "69120464070",
          reserve_in_usd: "8078491991",
          volume_usd: { h24: "563992262", h1: "20000000" },
          txns: { h24: { buys: 100000, sells: 98000 } },
        },
      },
    },
    info: {
      data: {
        attributes: {
          name: "USD Coin",
          symbol: "USDC",
          gt_score: 79.22,
          gt_verified: true,
          mint_authority: "BJE5MMbqXjVwjAF7oxwPYXnTXDyspzZyt4vwenNw5ruG",
          freeze_authority: "7dGbd2QZcCKcTndnHcTL8q7SMVXAkp688NTQYwrRCrar",
          is_honeypot: "unknown",
          holders: { count: 9608016, distribution_percentage: { top_10: 39.035, "11_20": 5.244, "21_40": 4.7122, rest: 51.0088 } },
        },
      },
    },
    pools: {
      data: [
        {
          id: "big-new",
          attributes: {
            name: "MONERO / USDC",
            dex: "Raydium",
            reserve_in_usd: "8078491991",
            volume_usd: { h24: "190504" },
            pool_created_at: "2026-12-01T16:07:24Z",
            locked_liquidity_percentage: null,
          },
        },
        {
          id: "old",
          attributes: {
            name: "SOL / USDC",
            dex: "Raydium",
            reserve_in_usd: "18291348",
            volume_usd: { h24: "93677450" },
            pool_created_at: "2026-05-01T00:00:06Z",
            locked_liquidity_percentage: null,
          },
        },
      ],
    },
    ohlcvDay: null,
    ohlcvHour: null,
    topHolders: null,
    holdersChart: null,
    rpcMint: {
      status: "ok",
      programOwner: "spl-token",
      programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
      mintAuthority: "BJE5MMbqXjVwjAF7oxwPYXnTXDyspzZyt4vwenNw5ruG",
      freezeAuthority: "7dGbd2QZcCKcTndnHcTL8q7SMVXAkp688NTQYwrRCrar",
      mintAuthorityExecutable: false,
      freezeAuthorityExecutable: false,
      extensions: [],
      fetchedAt: "2026-12-02T00:00:00Z",
    },
    sources: {
      info: { endpoint: "GET /info", fetchedAt: "2026-12-01T00:00:00Z", status: "ok" },
      pools: { endpoint: "GET /pools", fetchedAt: "2026-12-01T00:00:00Z", status: "ok" },
      tokenData: { endpoint: "GET /tokens", fetchedAt: "2026-12-01T00:00:00Z", status: "ok" },
      rpcMint: { endpoint: "Solana RPC getAccountInfo", fetchedAt: "2026-12-01T00:00:00Z", status: "ok" },
    },
    ...overrides,
  };
}

describe("kalibrasi v3", () => {
  it("RPC membuktikan mint/freeze dicabut padahal CoinGecko bilang aktif => pass 8+7", () => {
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
    input.rpcMint = {
      status: "ok",
      programOwner: "spl-token",
      programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
      mintAuthority: null,
      freezeAuthority: null,
      mintAuthorityExecutable: null,
      freezeAuthorityExecutable: null,
      extensions: [],
      fetchedAt: "2026-12-02T00:00:00Z",
    };
    const r = scoreToken(input);
    expect(r.checks.find((c) => c.id === "mint")!.points).toBe(8);
    expect(r.checks.find((c) => c.id === "freeze")!.points).toBe(7);
    expect(r.checks.find((c) => c.id === "mint")!.rawValue).toBe("revoked");
  });

  it("established + otoritas aktif (USDC-like) => mint/freeze setengah poin, honeypot 5, SAFE", () => {
    const r = scoreToken(establishedInput());
    expect(r.checks.find((c) => c.id === "mint")!.points).toBe(4);
    expect(r.checks.find((c) => c.id === "mint")!.status).toBe("warning");
    expect(r.checks.find((c) => c.id === "freeze")!.points).toBe(4);
    expect(r.checks.find((c) => c.id === "honeypot")!.points).toBe(5);
    expect(r.verdict).toBe("SAFE");
    expect(r.score).toBeGreaterThanOrEqual(70);
  });

  it("RPC down => fallback ke CoinGecko, established partial tetap jalan", () => {
    const input = establishedInput({
      rpcMint: {
        status: "error",
        programOwner: null,
        programId: null,
        mintAuthority: null,
        freezeAuthority: null,
        mintAuthorityExecutable: null,
        freezeAuthorityExecutable: null,
        extensions: [],
        fetchedAt: "2026-12-02T00:00:00Z",
        error: "RPC tidak bisa dihubungi",
      },
    });
    const r = scoreToken(input);
    expect(r.checks.find((c) => c.id === "mint")!.points).toBe(4);
    expect(r.checks.find((c) => c.id === "freeze")!.points).toBe(4);
    expect(r.verdict).toBe("SAFE");
  });

  it("pool-age memakai pool tertua, bukan pool terbesar yang baru", () => {
    const input = establishedInput();
    const r = scoreToken(input);
    const check = r.checks.find((c) => c.id === "pool-age")!;
    expect(check.points).toBe(4);
    expect(check.rawValue).toContain("pool tertua");
  });

  it("BONK-like (tidak established, RPC revoked) => honeypot tetap 0, skor < 70", () => {
    const input = establishedInput({
      price: { BONK: { usd: 0.00000217, usd_24h_vol: 881049, total_reserve_in_usd: 217214, usd_market_cap: 191716988 } },
      tokenData: {
        data: {
          attributes: {
            name: "Bonk",
            symbol: "BONK",
            price_usd: "0.00000217",
            fdv_usd: "191716988",
            market_cap_usd: "191716988",
            reserve_in_usd: "217214",
            volume_usd: { h24: "881049" },
          },
        },
      },
      info: {
        data: {
          attributes: {
            name: "Bonk",
            symbol: "BONK",
            gt_score: 59.36,
            gt_verified: true,
            mint_authority: "SomeOwner111111111111111111111111111111",
            freeze_authority: "SomeOwner111111111111111111111111111111",
            is_honeypot: "unknown",
            holders: { count: 1020824, distribution_percentage: { top_10: 40.592, "11_20": 9.9173, "21_40": 11.7257, rest: 37.765 } },
          },
        },
      },
      pools: {
        data: [
          { id: "p1", attributes: { name: "Bonk / USDC", reserve_in_usd: "197905", volume_usd: { h24: "500000" }, pool_created_at: "2026-05-01T01:08:20Z", locked_liquidity_percentage: null } },
          { id: "p2", attributes: { name: "Bonk / SOL", reserve_in_usd: "217214", volume_usd: { h24: "300000" }, pool_created_at: "2026-05-01T00:00:04Z", locked_liquidity_percentage: null } },
          { id: "p3", attributes: { name: "Bonk / SOL", reserve_in_usd: "51263", volume_usd: { h24: "80000" }, pool_created_at: "2024-03-19T03:11:43Z", locked_liquidity_percentage: null } },
        ],
      },
      rpcMint: {
        status: "ok",
        programOwner: "spl-token",
        programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
        mintAuthority: null,
        freezeAuthority: null,
        mintAuthorityExecutable: null,
        freezeAuthorityExecutable: null,
        extensions: [],
        fetchedAt: "2026-12-02T00:00:00Z",
      },
    });
    const r = scoreToken(input);
    expect(r.checks.find((c) => c.id === "mint")!.points).toBe(8);
    expect(r.checks.find((c) => c.id === "freeze")!.points).toBe(7);
    expect(r.checks.find((c) => c.id === "honeypot")!.points).toBe(0);
    expect(r.checks.find((c) => c.id === "locked")!.points).toBe(3);
    expect(r.score).toBe(58);
    expect(r.verdict).toBe("CAUTION");
  });

  it("BECKY-like (pump.fun <24 jam, liq <$10rb, RPC revoked) => AVOID kritis", () => {
    const input = establishedInput({
      price: { BECKY: { usd: 0.00000217, total_reserve_in_usd: 1692 } },
      tokenData: {
        data: {
          attributes: {
            name: "Be like Becky",
            symbol: "BECKY",
            price_usd: "0.00000217",
            fdv_usd: "2175",
            reserve_in_usd: "1692",
          },
        },
      },
      info: {
        data: {
          attributes: {
            name: "Be like Becky",
            symbol: "BECKY",
            gt_score: 21.82,
            gt_verified: false,
            mint_authority: "SomeOwner111111111111111111111111111111",
            freeze_authority: "SomeOwner111111111111111111111111111111",
            is_honeypot: "unknown",
            holders: null,
          },
        },
      },
      pools: {
        data: [
          { id: "p1", attributes: { name: "BECKY / SOL", reserve_in_usd: "1692", volume_usd: { h24: "100" }, pool_created_at: new Date(Date.now() - 3600_000).toISOString(), locked_liquidity_percentage: null } },
        ],
      },
      rpcMint: {
        status: "ok",
        programOwner: "spl-token-2022",
        programId: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
        mintAuthority: null,
        freezeAuthority: null,
        mintAuthorityExecutable: null,
        freezeAuthorityExecutable: null,
        extensions: ["metadataPointer", "tokenMetadata"],
        fetchedAt: "2026-12-02T00:00:00Z",
      },
    });
    const r = scoreToken(input);
    expect(r.score).toBe(45);
    expect(r.verdict).toBe("AVOID");
    expect(r.redFlags.some((f) => f.label === "Pool < 24 jam + likuiditas <$10rb")).toBe(true);
    expect(r.redFlags.some((f) => f.label === "Mint + freeze aktif dengan likuiditas <$10rb")).toBe(false);
  });

  it("BABY-like (low-liq lama, RPC revoked) => tetap AVOID lewat skor", () => {
    const input = establishedInput({
      price: { BABY: { usd: 0.00000139, usd_24h_vol: 31.39, total_reserve_in_usd: 2617, usd_market_cap: 17143 } },
      tokenData: {
        data: {
          attributes: {
            name: "Baby Samo Coin",
            symbol: "BABY",
            price_usd: "0.00000139",
            fdv_usd: "16634",
            market_cap_usd: "17143",
            reserve_in_usd: "2617",
            volume_usd: { h24: "31.39" },
          },
        },
      },
      info: {
        data: {
          attributes: {
            name: "Baby Samo Coin",
            symbol: "BABY",
            gt_score: 47.01,
            gt_verified: true,
            mint_authority: "SomeOwner111111111111111111111111111111",
            freeze_authority: "SomeOwner111111111111111111111111111111",
            is_honeypot: "unknown",
            holders: { count: 4671, distribution_percentage: { top_10: 60.5092, "11_20": 9, "21_40": 10, rest: 20 } },
          },
        },
      },
      pools: {
        data: [
          { id: "p1", attributes: { name: "BABY / USDC", reserve_in_usd: "2617", volume_usd: { h24: "31" }, pool_created_at: "2025-05-13T09:03:40Z", locked_liquidity_percentage: null } },
          { id: "p2", attributes: { name: "BABY / SOL", reserve_in_usd: "619", volume_usd: { h24: "5" }, pool_created_at: "2022-04-28T11:24:31Z", locked_liquidity_percentage: null } },
        ],
      },
      rpcMint: {
        status: "ok",
        programOwner: "spl-token",
        programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
        mintAuthority: null,
        freezeAuthority: null,
        mintAuthorityExecutable: null,
        freezeAuthorityExecutable: null,
        extensions: [],
        fetchedAt: "2026-12-02T00:00:00Z",
      },
    });
    const r = scoreToken(input);
    expect(r.score).toBe(43);
    expect(r.verdict).toBe("AVOID");
    expect(r.redFlags.some((f) => f.label === "Mint + freeze aktif dengan likuiditas <$10rb")).toBe(false);
  });
});
