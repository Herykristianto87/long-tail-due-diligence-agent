// Validasi alamat token Solana (mint address, base58, 32-44 karakter).
// Bukan validasi on-chain — hanya bentuk alamat. Token yang bentuknya
// valid tapi tidak ada di CoinGecko tetap ditangani sebagai INSUFFICIENT_DATA.

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isValidSolanaAddress(address: string): boolean {
  if (typeof address !== "string") return false;
  return BASE58_RE.test(address.trim());
}

export function normalizeAddress(address: string): string {
  return address.trim();
}

export function validateAddress(address: unknown): { ok: true; address: string } | { ok: false; error: string } {
  if (typeof address !== "string" || address.trim().length === 0) {
    return { ok: false, error: "Alamat token wajib diisi." };
  }
  const clean = address.trim();
  if (!isValidSolanaAddress(clean)) {
    return {
      ok: false,
      error:
        "Alamat tidak valid. Alamat token Solana adalah base58, 32-44 karakter (tanpa 0, O, I, l). Contoh: So11111111111111111111111111111111111111112",
    };
  }
  return { ok: true, address: clean };
}
