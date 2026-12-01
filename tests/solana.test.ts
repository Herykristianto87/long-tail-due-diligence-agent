import { describe, expect, it, vi } from "vitest";
import { getMintAuthorities, parseMintAccount } from "../src/lib/solana";

describe("getMintAuthorities (unwrap {context, value})", () => {
  it("mengurai .value dari result getAccountInfo, bukan seluruh result", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          result: {
            context: { slot: 1 },
            value: {
              owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
              executable: false,
              data: {
                program: "spl-token",
                space: 82,
                parsed: { info: { decimals: 9, freezeAuthority: null, isInitialized: true, mintAuthority: null, supply: "0" } },
              },
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    try {
      const r = await getMintAuthorities("So11111111111111111111111111111111111111112");
      expect(r.status).toBe("ok");
      expect(r.programOwner).toBe("spl-token");
      expect(r.mintAuthority).toBeNull();
      expect(r.freezeAuthority).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("parseMintAccount (Solana RPC jsonParsed)", () => {
  it("SPL Token mint dengan otoritas dicabut => revoked", () => {
    const r = parseMintAccount(
      {
        owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
        executable: false,
        data: {
          program: "spl-token",
          space: 82,
          parsed: {
            info: {
              decimals: 9,
              freezeAuthority: null,
              isInitialized: true,
              mintAuthority: null,
              supply: "0",
            },
          },
        },
      },
      "2026-12-02T00:00:00Z",
    );
    expect(r?.status).toBe("ok");
    expect(r?.programOwner).toBe("spl-token");
    expect(r?.mintAuthority).toBeNull();
    expect(r?.freezeAuthority).toBeNull();
    expect(r?.extensions).toEqual([]);
  });

  it("SPL Token mint dengan otoritas aktif => alamat base58 terbaca", () => {
    const r = parseMintAccount(
      {
        owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
        executable: false,
        data: {
          program: "spl-token",
          space: 82,
          parsed: {
            info: {
              decimals: 6,
              freezeAuthority: "7dGbd2QZcCKcTndnHcTL8q7SMVXAkp688NTQYwrRCrar",
              isInitialized: true,
              mintAuthority: "BJE5MMbqXjVwjAF7oxwPYXnTXDyspzZyt4vwenNw5ruG",
              supply: "8354682433573811",
            },
          },
        },
      },
      "2026-12-02T00:00:00Z",
    );
    expect(r?.mintAuthority).toBe("BJE5MMbqXjVwjAF7oxwPYXnTXDyspzZyt4vwenNw5ruG");
    expect(r?.freezeAuthority).toBe("7dGbd2QZcCKcTndnHcTL8q7SMVXAkp688NTQYwrRCrar");
  });

  it("Token-2022 mint => program + daftar extension terbaca", () => {
    const r = parseMintAccount(
      {
        owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
        executable: false,
        data: {
          program: "spl-token-2022",
          space: 381,
          parsed: {
            info: {
              decimals: 6,
              extensions: [
                { extension: "metadataPointer", state: {} },
                { extension: "tokenMetadata", state: {} },
              ],
              freezeAuthority: null,
              isInitialized: true,
              mintAuthority: null,
              supply: "1000000000000000",
            },
          },
        },
      },
      "2026-12-02T00:00:00Z",
    );
    expect(r?.programOwner).toBe("spl-token-2022");
    expect(r?.extensions).toEqual(["metadataPointer", "tokenMetadata"]);
    expect(r?.mintAuthority).toBeNull();
  });

  it("akun tidak ada / bukan mint token => null", () => {
    expect(parseMintAccount(null, "2026-12-02T00:00:00Z")).toBeNull();
    expect(
      parseMintAccount(
        { owner: "11111111111111111111111111111111", executable: false, data: { program: "system", parsed: { info: {} } } },
        "2026-12-02T00:00:00Z",
      ),
    ).toBeNull();
    expect(
      parseMintAccount(
        { owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", executable: false, data: ["aGVsbG8=", "base64"] },
        "2026-12-02T00:00:00Z",
      ),
    ).toBeNull();
  });
});
