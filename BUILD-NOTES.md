# BUILD NOTES — v1 (1 Des 2026, ~23:00 WIB)

## Status build

- `npm run build` — **LOLOS** (Next.js 14.2.35, setelah upgrade dari 14.2.18 karena warning vulnerability).
- `npm test` (vitest) — **7/7 LOLOS** (`tests/scoring.test.ts`).
- Server lokal: **jalan di http://localhost:3100** (`npm start -p 3100`, proses `next-server` masih hidup saat notes ini ditulis).
- Landing `/` — 200. Halaman verdict `/token/[address]` — 200. Alamat invalid → 400 dengan pesan jelas.

## Yang jalan end-to-end

- Scaffold Next.js 14 App Router + TypeScript + Tailwind, satu repo, sesuai research-plan §4.2 (minus watchlist — out of scope v1).
- `lib/coingecko.ts`: fetch server-side saja, cache 60 detik, timeout 8 detik, retry backoff (429/5xx + 401 flaky), mode demo/pro via `COINGECKO_API_TYPE`. Key tidak pernah ke browser.
- `lib/scoring.ts`: rubrik deterministik Security 35 / Liquidity 25 / Holders 20 / Activity 20, red flag kritis mengalahkan skor, honeypot unknown = 0 poin + label.
- `lib/validate.ts` + `lib/explain.ts` (deterministik, tanpa mengarang berita).
- API: `POST /api/analyze`, `GET /api/price?addresses=…`.
- UI: landing + contoh token, VerdictCard, 4 PillarCard, CheckRow expandable (nilai mentah + endpoint + waktu fetch UTC), PriceChart SVG sederhana, HoldersPanel, pool teratas, daftar degrade, footer "Data by CoinGecko API" + disclaimer bukan saran investasi.
- `.env.example` persis research-plan §4.3. `.gitignore` (.env, node_modules, .vercel). Tidak ada API key asli di repo/chat/file mana pun.
- README.md lengkap sesuai §4.4 (How CoinGecko API is used, How Solana is used, rubrik, setup, limitations, What was built since 1 Dec).

## Token uji (mode Demo TANPA key — lihat temuan kunci di bawah)

| Token | Hasil (1 Des 2026 ~22:55–23:03 WIB) |
|---|---|
| SOL `So111…11112` | **CAUTION, skor 49/100**, Wrapped SOL, harga **$73,38**. Pilar: Security 13/35, Liquidity 13/25, Holders 10/20, Activity 13/20. Hanya endpoint `tokens/{address}` yang ok; 7 endpoint lain unavailable. |
| USDC `EPjFW…TDt1v` | **INSUFFICIENT_DATA** — semua 8 endpoint unavailable (401). |
| BONK `DezXA…PB263` | **INSUFFICIENT_DATA** — semua 8 endpoint unavailable (401). |

Catatan kalibrasi: SOL 49/CAUTION di mode tanpa key **bukan** cerminan rubrik yang salah — 13 dari 14 check berstatus "unknown" (data tidak tersedia) dan hanya dapat setengah poin. Dengan key Demo/Analyst, check Security/Liquidity/Holders akan terisi dan skor SOL/USDC/BONK yang sehat diperkirakan naik ke zona SAFE. Kalibrasi 6 token (§3.3 research-plan) **belum bisa dilakukan** sampai key ada.

## TEMUAN KUNCI — tanpa API key, aplikasi tidak bisa berfungsi penuh

1. **Endpoint onchain CoinGecko butuh key, bahkan di "Demo".** Tanpa key: `token_price`, `tokens/{address}/info`, `pools`, `ohlcv`, `top_holders`, `holders_chart` konsisten **401** ("Requests without API key are not allowed for this endpoint").
2. **Satu-satunya pengecualian: `tokens/{address}` kadang lolos tanpa key — dan itu flaky + tergantung token.** Teramati 1 Des 2026: SOL 200 → 401 → 401 → 200 → 200 → 200 → 401 → 200; USDC/BONK konsisten 401 setelah pukul ~16:00 UTC. Dugaan: kuota no-key dari IP egress bersama cepat habis / respons SOL ikut ter-cache. Bukan perilaku yang bisa diandalkan.
3. **`/simple/price` tetap 200 tanpa key** (hanya untuk coin ID, bukan alamat token) — dipakai `getSolPrice()` untuk benchmark, bukan untuk verdict.
4. **Dampak:** mode Demo tanpa key = verdict hanya dari `tokens/{address}` bila beruntung, selebihnya INSUFFICIENT_DATA. **Demo key gratis (tanpa kartu) atau Analyst key hackathon adalah prasyarat demo yang bisa diandalkan.** Ini aksi akun user/parent (daftar CoinGecko / isi form tally.so/r/4arjxO sebelum 12 Des 23:59 UTC) — subagent tidak boleh isi form/login.
5. **Perbaikan yang sudah diterapkan karena temuan ini:**
   - 401 diperlakukan sebagai "unavailable" (bukan error total) + retry 1–2x dengan backoff (karena 401-nya flaky).
   - `fetch(..., { cache: "no-store" })` di `lib/coingecko.ts` — Next.js mem-patch fetch dan sempat menyajikan respons 401 lama dari Data Cache-nya sendiri; cache 60 detik sudah dikelola manual via Map.
   - Debug route `/api/debug` sempat dibuat untuk diagnosis, lalu **dihapus** — tidak ada di repo final.

## Yang degrade di mode Demo (tanpa key / dengan Demo key)

- Tanpa key: OHLCV (grafik kosong + pesan jujur), top holders, holders chart, info keamanan (honeypot/mint/freeze/GT Score) — semua "tidak tersedia".
- Dengan Demo key (belum diuji — key belum ada): `token_price`, `info`, `pools` diperkirakan jalan; OHLCV/top_holders/holders_chart tetap butuh Analyst → tetap degrade dengan label.
- Dengan Analyst key (belum ada): semua 8 endpoint jalan; grafik + holders + "why did it move?" penuh.

## Yang belum selesai untuk v1 penuh

- Watchlist/monitor (polling 60 dtk, snapshot 15 mnt, alert in-app) — sesuai scope tugas ini, sengaja belum dibangun.
- Video demo ≤3 menit + screenshot/GIF untuk README.
- Kalibrasi rubrik 6 token (§3.3) — tertahan key (lihat temuan kunci).
- Deploy Vercel + repo GitHub publik + submit Superteam — sesuai perintah, TIDAK dilakukan di tugas ini (lewat browser nanti).
- `lib/explain.ts` sudah ditulis + teruji logikanya, tapi belum ada API route `/api/explain` / kartu UI WhyMovedCard (bagian dari mode monitor, hari 9 di jadwal).
- Next.js 14.2.35 (patched) — bukan 14.2.18 seperti rencana awal, karena 14.2.18 kena warning vulnerability.

## Cara menjalankan ulang

```bash
cd ~/workspace/long-tail/long-tail-due-diligence-agent
npm install
cp .env.example .env   # isi COINGECKO_API_KEY bila ada
npm run build && npm start -- -p 3100
npm test
```

---

# BUILD NOTES — v2 (1 Des 2026, ~23:03–23:20 WIB)

## Status build

- `npm run build` — **LOLOS** (2x build di sesi ini, build terakhir setelah perbaikan jendela explain).
- `npm test` (vitest) — **19/19 LOLOS** (scoring 7 + explain 6 + watchlist 6).
- Server lokal: **jalan di http://localhost:3100** (build terbaru, PID 9888, restart setelah build terakhir).
- Rubrik scoring **TIDAK diubah** — sesuai perintah (kalibrasi menunggu API key).

## Yang ditambah di v2

1. **`POST /api/explain` + `WhyMovedCard`** — pakai `lib/explain.ts` yang sudah ada. Response berisi explanation (triggered, triggerReason, bullets dengan angka + sumber + confidence), snapshot before/after, `windowLabel`, daftar `missing`, dan sumber per endpoint. Kartu UI di halaman verdict: loading skeleton, error state + tombol "Coba lagi", status "tidak ada pergerakan tajam" + angka perubahannya, bullet terpicu + badge confidence + sumber, dan catatan data yang tidak tersedia.
2. **Mode monitor/watchlist** — halaman `/watchlist`, tombol "+ Pantau token ini" di halaman verdict (maks 10, tanpa duplikat, link ke watchlist setelah ditambah), polling `GET /api/price` tiap 60 detik saat halaman terbuka, snapshot baseline di localStorage (`dd-agent-watchlist-v1`) + server memory tidak dipakai (v2 murni localStorage — dicatat jujur di UI + README), alert in-app: harga ±10% atau likuiditas turun >20% **sejak ditambahkan** (alert dibuat sekali per jenis, dihapus saat kondisi membaik). Empty state dengan contoh token, error state polling + tombol coba lagi, hapus per token.
3. **Polish kualitas juara:**
   - Loading skeleton halaman verdict diperluas (verdict + 4 pilar + 2 chart + holders).
   - Error state analisis: penyebab kemungkinan + tombol "Coba lagi" (retry counter), tanpa skor palsu.
   - `INSUFFICIENT_DATA`: tombol contoh token (SOL/USDC/BONK) + "Coba lagi alamat ini".
   - Nav "Watchlist" di header + link watchlist di landing.
   - Atribusi "Data by CoinGecko API" di footer (sudah v1), bawah pool, bawah holders, bawah WhyMovedCard, dan bawah watchlist.
   - README diperbarui: section "Why did it move?", section "Watchlist / monitor (v2)", limitations + out-of-scope diperbarui.
4. **Perbaikan nyata dari uji live — jendela explain 1 jam → fallback 24 jam.** Temuan: `/simple/price` **tidak mengembalikan perubahan 1 jam** (`include_1hr_change` diabaikan server — terverifikasi langsung 1 Des 2026, hanya `usd_24h_change` yang kembali) dan `price_change h1` di `tokenData` sering null di mode Demo. Akibatnya "why did it move?" hampir tidak pernah bisa terpicu. Perbaikan: `getSolPrice()` kini memakai `include_24hr_change`; route explain memakai jendela 1 jam bila data h1 ada, kalau tidak fallback ke 24 jam (harga awal jendela direkonstruksi dari `price_change h24`); `windowLabel` ("1 jam" | "24 jam") dibawa ke semua teks bullet supaya tidak salah klaim; daftar `missing` kini menulis "perubahan harga 1 jam dan 24 jam" bila keduanya null. Test baru untuk jendela 24 jam lolos.

## Hasil uji end-to-end (localhost:3100, build terbaru)

| Uji | Hasil |
|---|---|
| Landing `/` | 200 |
| `/watchlist` | 200, judul + empty state + nav tampil di HTML |
| Verdict SOL `/token/So111…11112` | 200 |
| `POST /api/explain` SOL (data tersedia sebagian) | 200 — `triggered: false` (benar, tidak ada gerakan tajam), `priceUsd: 73,38`, `missing` jujur (likuiditas, holder, volume 1 jam, pergerakan SOL) |
| `POST /api/explain` SOL + `before` sintetis (harga 60 → 73,38 = +22,3%) | 200 — `triggered: true`, bullet "tidak dapat ditentukan" (benar: volume/likuiditas/holder tidak tersedia, jadi tidak dikarang) |
| `POST /api/explain` alamat invalid / body kosong | 400 dengan pesan jelas |
| `POST /api/analyze` SOL (retry setelah jeda) | CAUTION 49/100, harga $73,38 (sama seperti v1) |
| Watchlist tambah/hapus (logika) | 6/6 test unit lolos (duplikat, maks 10, alert ±10%, alert likuiditas ≥20%, dedupe + clear, remove) |
| Polling watchlist di browser | **Belum diuji di browser** (hanya logika + render SSR) — perlu klik manual: tambah dari verdict → buka /watchlist → tunggu 60 detik |

## Kualitas yang MASIH GAGAL / belum terbukti (jujur)

1. **Tanpa API key, demo live tetap tidak bisa diandalkan — ini blocker terbesar menuju juara.** Dalam sesi v2 ini: `POST /api/analyze` SOL sempat kembali `INSUFFICIENT_DATA` (semua endpoint 401), `/api/price` sempat 429, dan 3 percobaan `POST /api/explain` BONK berturut-turut (selama ~2,5 menit) semuanya mengembalikan semua field null. Kuota no-key dari IP egress bersama habis/flaky. Jalur fallback 24 jam **belum pernah terverifikasi live** dengan data nyata (hanya lewat test unit + `before` sintetis) — butuh satu percobaan saat tokenData kembali 200, atau key Demo/Analyst. **Tanpa key, juri yang membuka demo bisa mendapat halaman kosong/INSUFFICIENT_DATA — itu yang paling merusak peluang juara.**
2. **Alert "dalam 1 jam" belum didukung** — alert watchlist memakai baseline saat ditambahkan (label jujur di UI). Jendela 1 jam butuh snapshot server berkala (cron 15 menit) — belum dibangun.
3. **Kalibrasi rubrik 6 token belum bisa** — tertahan key (sama seperti v1).
4. **Video demo ≤3 menit + screenshot/GIF belum ada.**
5. **Deploy Vercel + repo GitHub publik + submit Superteam belum dilakukan** (sesuai perintah, lewat browser/parent).
6. **Tidak ada API key asli di repo** — grep hanya menemukan nama env var `COINGECKO_API_KEY` di `lib/coingecko.ts` (server-side), tidak ada nilai key di file mana pun.
