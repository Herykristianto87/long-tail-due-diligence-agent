// Client CoinGecko API — SERVER-SIDE ONLY.
// Key tidak pernah ke browser. Semua call lewat API route Next.js.
// - Cache in-memory 60 detik per (endpoint + alamat)
// - Timeout 8 detik, retry backoff eksponensial (429/5xx), maks 2 retry
// - Mode demo/pro via COINGECKO_API_TYPE; tanpa key, paksa mode demo
//   tanpa header (endpoint Demo publik tetap merespons dengan rate limit rendah).
// - Endpoint Analyst (OHLCV, top_holders, holders_chart) degrade graceful:
//   403/404 -> status "unavailable", bukan error total.

export type FetchStatus = "ok" | "unavailable" | "error";

export interface SourceResult<T> {
  data: T | null;
  endpoint: string;
  fetchedAt: string;
  status: FetchStatus;
  error?: string;
}

export type ApiType = "demo" | "pro";

export interface CgConfig {
  base: string;
  headerName: string | null;
  apiKey: string | null;
  apiType: ApiType;
}

export function getCgConfig(): CgConfig {
  const rawType = (process.env.COINGECKO_API_TYPE || "demo").toLowerCase();
  const apiType: ApiType = rawType === "pro" ? "pro" : "demo";
  const apiKey = process.env.COINGECKO_API_KEY?.trim() || null;
  // Tanpa key, paksa demo tanpa header — pro base tanpa key tidak berguna.
  if (!apiKey) {
    return { base: "https://api.coingecko.com/api/v3", headerName: null, apiKey: null, apiType: "demo" };
  }
  if (apiType === "pro") {
    return { base: "https://pro-api.coingecko.com/api/v3", headerName: "x-cg-pro-api-key", apiKey, apiType };
  }
  return { base: "https://api.coingecko.com/api/v3", headerName: "x-cg-demo-api-key", apiKey, apiType };
}

// ---------- cache 60 detik ----------
const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { at: number; value: unknown }>();

function cacheGet<T>(key: string): T | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(key);
    return undefined;
  }
  return hit.value as T;
}
function cacheSet(key: string, value: unknown) {
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 500) {
    const first = cache.keys().next().value;
    if (first) cache.delete(first);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function cgFetch<T>(path: string): Promise<SourceResult<T>> {
  const cfg = getCgConfig();
  const url = `${cfg.base}${path}`;
  const fetchedAt = new Date().toISOString();
  const cached = cacheGet<SourceResult<T>>(url);
  if (cached) return cached;

  const headers: Record<string, string> = { Accept: "application/json" };
  if (cfg.headerName && cfg.apiKey) headers[cfg.headerName] = cfg.apiKey;

  let lastError = "";
  for (let attempt = 0; attempt <= 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      // cache: "no-store" — Next.js mem-patch fetch dan bisa menyajikan
      // respons 401 lama dari Data Cache-nya sendiri; cache 60 detik
      // sudah dikelola manual di atas (Map), jadi matikan cache Next.
      const res = await fetch(url, { headers, signal: ctrl.signal, cache: "no-store" });
      clearTimeout(timer);
      if (res.status === 403 || res.status === 404) {
        const result: SourceResult<T> = {
          data: null,
          endpoint: `GET ${path}`,
          fetchedAt,
          status: "unavailable",
          error: `HTTP ${res.status} — endpoint tidak tersedia di plan ini / data tidak ada`,
        };
        cacheSet(url, result);
        return result;
      }
      // 401 tanpa key bersifat FLAKY dari IP egress bersama ini
      // (request yang sama bisa 200 lalu 401 lalu 200 lagi — teramati
      // 1 Des 2026). Retry 1x dengan jeda sebelum menyerah.
      if (res.status === 401) {
        lastError = "HTTP 401 — endpoint ini butuh API key (Demo/Analyst). Tanpa key, CoinGecko menolak request.";
        await sleep(800 * Math.pow(2, attempt));
        continue;
      }
      if (res.status === 429) {
        lastError = "HTTP 429 rate limit";
        await sleep(500 * Math.pow(2, attempt));
        continue;
      }
      if (!res.ok) {
        lastError = `HTTP ${res.status}`;
        if (res.status >= 500) {
          await sleep(500 * Math.pow(2, attempt));
          continue;
        }
        const result: SourceResult<T> = {
          data: null,
          endpoint: `GET ${path}`,
          fetchedAt,
          status: "error",
          error: lastError,
        };
        return result;
      }
      const data = (await res.json()) as T;
      const result: SourceResult<T> = { data, endpoint: `GET ${path}`, fetchedAt, status: "ok" };
      cacheSet(url, result);
      return result;
    } catch (e) {
      clearTimeout(timer);
      lastError = e instanceof Error ? e.message : String(e);
      if (attempt < 2) await sleep(500 * Math.pow(2, attempt));
    }
  }
  return {
    data: null,
    endpoint: `GET ${path}`,
    fetchedAt,
    status: lastError.startsWith("HTTP 401") ? "unavailable" : "error",
    error: lastError || "fetch gagal",
  };
}

// ---------- tipe respons (longgar, field di-parse defensif) ----------

export interface TokenPriceEntry {
  usd?: number;
  usd_24h_change?: number;
  usd_market_cap?: number;
  usd_24h_vol?: number;
  total_reserve_in_usd?: number;
}
export type TokenPriceMap = Record<string, TokenPriceEntry>;

export interface TokenDataAttr {
  address?: string;
  name?: string;
  symbol?: string;
  decimals?: number;
  price_usd?: string | number;
  fdv_usd?: string | number;
  market_cap_usd?: string | number;
  total_supply?: string | number;
  reserve_in_usd?: string | number;
  volume_usd?: { h24?: string | number; h1?: string | number };
  price_change_percentage?: { h24?: string | number; h1?: string | number };
  txns?: { h24?: { buys?: number; sells?: number }; h1?: { buys?: number; sells?: number } };
  coingecko_coin_id?: string | null;
}
export interface TokenDataResp {
  data?: { id?: string; attributes?: TokenDataAttr };
}

export interface TokenInfoAttr {
  name?: string;
  symbol?: string;
  description?: string;
  image?: { large?: string; small?: string; thumb?: string };
  coingecko_coin_id?: string | null;
  gt_score?: number | null;
  gt_verified?: boolean | null;
  gt_score_details?: Record<string, number | null>;
  mint_authority?: string | null;
  freeze_authority?: string | null;
  is_honeypot?: string | boolean | null;
  is_nsfw?: boolean | null;
  holders?: {
    count?: number | null;
    distribution_percentage?: Record<string, number | null>;
  } | null;
  launchpad_details?: { name?: string | null; graduated?: boolean | null; bonding_curve_progress?: number | null } | null;
}
export interface TokenInfoResp {
  data?: { id?: string; attributes?: TokenInfoAttr };
}

export interface PoolAttr {
  name?: string;
  address?: string;
  dex?: string;
  reserve_in_usd?: string | number;
  fdv_usd?: string | number;
  market_cap_usd?: string | number;
  volume_usd?: { h24?: string | number; h1?: string | number };
  pool_created_at?: string;
  locked_liquidity_percentage?: number | null;
}
export interface PoolsResp {
  data?: { id?: string; attributes?: PoolAttr }[];
}

export interface OhlcvResp {
  data?: { attributes?: { ohlcv_list?: [number, number, number, number, number, number][] } };
}

export interface TopHoldersResp {
  data?: { attributes?: { holders?: { address?: string; amount?: number; percentage?: number; value_usd?: number }[] } };
}

export interface HoldersChartResp {
  data?: { attributes?: { holder_count?: [number, number][] } };
}

// ---------- endpoint wrappers ----------

export function getTokenPrice(addresses: string[]) {
  const list = addresses.join(",");
  return cgFetch<TokenPriceMap>(
    `/onchain/simple/networks/solana/token_price/${list}?include_24hr_price_change=true&include_24hr_vol=true&include_market_cap=true&include_total_reserve_in_usd=true`,
  );
}

export function getTokenData(address: string) {
  return cgFetch<TokenDataResp>(`/onchain/networks/solana/tokens/${address}`);
}

export function getTokenInfo(address: string) {
  return cgFetch<TokenInfoResp>(`/onchain/networks/solana/tokens/${address}/info`);
}

export function getTopPools(address: string) {
  return cgFetch<PoolsResp>(`/onchain/networks/solana/tokens/${address}/pools`);
}

export function getTokenOhlcv(address: string, timeframe: "day" | "hour") {
  return cgFetch<OhlcvResp>(`/onchain/networks/solana/tokens/${address}/ohlcv/${timeframe}`);
}

export function getTopHolders(address: string) {
  return cgFetch<TopHoldersResp>(`/onchain/networks/solana/tokens/${address}/top_holders?holders=max`);
}

export function getHoldersChart(address: string, days: 7 | 30 = 7) {
  return cgFetch<HoldersChartResp>(`/onchain/networks/solana/tokens/${address}/holders_chart?days=${days}`);
}

export function getSolPrice() {
  // Catatan: /simple/price TIDAK mengembalikan perubahan 1 jam
  // (include_1hr_change diabaikan server — terverifikasi 1 Des 2026).
  // Yang ada hanya usd_24h_change; pakai itu sebagai benchmark.
  return cgFetch<Record<string, { usd?: number; usd_24h_change?: number }>>(
    `/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true`,
  );
}

export function num(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const n = typeof v === "string" ? parseFloat(v) : v;
  return Number.isFinite(n) ? n : null;
}
