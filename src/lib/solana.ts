// Solana RPC publik (tanpa key) — sumber kedua untuk mint/freeze authority.
// CoinGecko /info kadang salah/stale: terbukti 2 Des 2026, SOL, BONK, POPCAT,
// BECKY, dan BABY dilaporkan "mint/freeze masih aktif" padahal on-chain
// otoritasnya sudah dicabut (diverifikasi di 2 RPC independen).
// RPC adalah ground truth; CoinGecko hanya fallback bila RPC tidak bisa
// dihubungi. Tidak ada key, tidak ada signing — hanya baca akun publik.
// Gagal RPC TIDAK menggagalkan analisis: scoring fallback ke data CoinGecko.

export type RpcStatus = "ok" | "unavailable" | "error";

export interface MintAuthorityInfo {
  status: RpcStatus;
  // "spl-token" | "spl-token-2022" | null (null bila RPC tidak bisa menjawab)
  programOwner: string | null;
  programId: string | null;
  // null = otoritas dicabut (tidak ada). String = alamat base58 pemegang otoritas.
  // Hanya bermakna bila status === "ok".
  mintAuthority: string | null;
  freezeAuthority: string | null;
  // true = otoritas dipegang akun program (executable), bukan wallet.
  mintAuthorityExecutable: boolean | null;
  freezeAuthorityExecutable: boolean | null;
  // Nama extension Token-2022 (mis. "transferHook"); kosong untuk SPL Token.
  extensions: string[];
  fetchedAt: string;
  error?: string;
}

const RPC_URLS = [
  "https://api.mainnet-beta.solana.com",
  "https://solana-rpc.publicnode.com",
];
const RPC_TIMEOUT_MS = 6000;
const CACHE_TTL_MS = 60_000;

const cache = new Map<string, { at: number; value: MintAuthorityInfo }>();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface RpcAccountValue {
  owner?: string;
  executable?: boolean;
  data?: { program?: string; parsed?: { info?: Record<string, unknown> }; space?: number } | [string, string];
}

async function rpcCall<T>(url: string, method: string, params: unknown[]): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), RPC_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: ctrl.signal,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { result?: T; error?: { message?: string } };
    if (json.error) throw new Error(json.error.message ?? "RPC error");
    return json.result as T;
  } finally {
    clearTimeout(timer);
  }
}

// Parser murni (unit-testable): ubah nilai getAccountInfo (jsonParsed)
// menjadi field otoritas. Mengembalikan null bila bukan akun mint yang bisa
// di-parse (akun tidak ada, data bukan jsonParsed, program bukan token).
export function parseMintAccount(
  value: RpcAccountValue | null,
  fetchedAt: string,
): MintAuthorityInfo | null {
  if (!value || !value.data || Array.isArray(value.data) || !value.data.parsed) return null;
  const program = value.data.program ?? null;
  if (program !== "spl-token" && program !== "spl-token-2022") return null;
  const info = value.data.parsed.info ?? {};
  const mintAuthority = typeof info.mintAuthority === "string" ? info.mintAuthority : null;
  const freezeAuthority = typeof info.freezeAuthority === "string" ? info.freezeAuthority : null;
  const extensions: string[] = [];
  if (Array.isArray(info.extensions)) {
    for (const ext of info.extensions as { extension?: unknown }[]) {
      if (typeof ext?.extension === "string") extensions.push(ext.extension);
    }
  }
  return {
    status: "ok",
    programOwner: program,
    programId: value.owner ?? null,
    mintAuthority,
    freezeAuthority,
    mintAuthorityExecutable: null,
    freezeAuthorityExecutable: null,
    extensions,
    fetchedAt,
  };
}

export async function getMintAuthorities(address: string): Promise<MintAuthorityInfo> {
  const fetchedAt = new Date().toISOString();
  const cached = cache.get(address);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;

  const unavailable: MintAuthorityInfo = {
    status: "unavailable",
    programOwner: null,
    programId: null,
    mintAuthority: null,
    freezeAuthority: null,
    mintAuthorityExecutable: null,
    freezeAuthorityExecutable: null,
    extensions: [],
    fetchedAt,
  };

  let lastError = "";
  for (const url of RPC_URLS) {
    try {
      // getAccountInfo mengembalikan { context, value } — yang dipakai
      // adalah .value (objek akun), bukan seluruh result.
      const res = await rpcCall<{ value?: RpcAccountValue | null }>(url, "getAccountInfo", [
        address,
        { encoding: "jsonParsed", commitment: "confirmed" },
      ]);
      const value = res?.value ?? null;
      if (value === null) {
        cache.set(address, { at: Date.now(), value: { ...unavailable, error: "Akun mint tidak ditemukan di Solana." } });
        return { ...unavailable, error: "Akun mint tidak ditemukan di Solana." };
      }
      const parsed = parseMintAccount(value, fetchedAt);
      if (!parsed) {
        cache.set(address, { at: Date.now(), value: { ...unavailable, error: "Akun bukan mint SPL Token / Token-2022." } });
        return { ...unavailable, error: "Akun bukan mint SPL Token / Token-2022." };
      }
      // Otoritas non-null: cek apakah dipegang akun program (executable).
      const toCheck: { key: "mintAuthorityExecutable" | "freezeAuthorityExecutable"; addr: string }[] = [];
      if (parsed.mintAuthority) toCheck.push({ key: "mintAuthorityExecutable", addr: parsed.mintAuthority });
      if (parsed.freezeAuthority && parsed.freezeAuthority !== parsed.mintAuthority) {
        toCheck.push({ key: "freezeAuthorityExecutable", addr: parsed.freezeAuthority });
      }
      if (toCheck.length > 0) {
        try {
          // getMultipleAccounts juga mengembalikan { context, value: [...] }.
          const multi = await rpcCall<{ value?: (RpcAccountValue | null)[] }>(url, "getMultipleAccounts", [
            toCheck.map((t) => t.addr),
            { encoding: "base64", commitment: "confirmed" },
          ]);
          const accounts = multi?.value ?? [];
          toCheck.forEach((t, i) => {
            const acc = accounts?.[i];
            parsed[t.key] = acc === null ? false : acc.executable === true;
            if (parsed.freezeAuthority === parsed.mintAuthority && t.key === "mintAuthorityExecutable") {
              parsed.freezeAuthorityExecutable = parsed.mintAuthorityExecutable;
            }
          });
        } catch {
          // Gagal cek executable: bukan fatal, otoritas tetap dianggap wallet.
          for (const t of toCheck) parsed[t.key] = false;
        }
      }
      cache.set(address, { at: Date.now(), value: parsed });
      if (cache.size > 500) {
        const first = cache.keys().next().value;
        if (first) cache.delete(first);
      }
      return parsed;
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      await sleep(300);
    }
  }
  const err: MintAuthorityInfo = {
    status: "error",
    programOwner: null,
    programId: null,
    mintAuthority: null,
    freezeAuthority: null,
    mintAuthorityExecutable: null,
    freezeAuthorityExecutable: null,
    extensions: [],
    fetchedAt,
    error: lastError || "RPC Solana tidak bisa dihubungi",
  };
  return err;
}
