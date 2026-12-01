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

---

# BUILD NOTES — v3 kalibrasi (2 Des 2026, ~00:35–01:00 WIB)

## Masalah yang diperbaiki

Verifikasi live 2 Des 00:32 WIB (Demo key sudah di Vercel Production):
SOL **CAUTION 49/100**, USDC **CAUTION 50/100**, BONK **AVOID 43/100**.
SOL/USDC mentok ~50 — token established tidak boleh mentok CAUTION bawah.
Akar masalah (dari breakdown check live, bukan tebakan):

1. **CoinGecko `/info` SALAH soal mint/freeze.** Dilaporkan "masih aktif"
   untuk SOL, BONK, POPCAT, BECKY, BABY — padahal on-chain sudah dicabut.
   Diverifikasi langsung via Solana RPC `getAccountInfo` di 2 RPC independen
   (api.mainnet-beta.solana.com + solana-rpc.publicnode.com): semua 0/0
   (mintAuthorityOption = 0, freezeAuthorityOption = 0). Satu-satunya yang
   otoritasnya benar-benar aktif adalah USDC (Circle). Akibat: SOL/USDC/
   BONK kehilangan 15 poin (mint 8 + freeze 7) karena data yang salah.
2. **Pool-age salah ukur.** Umur diukur dari pool TERBESAR (reserve) —
   untuk SOL/USDC pool terbesar adalah pool MONERO baru berumur 1 jam–3,1
   hari (dibuat 1 Des 2026), padahal pool SOL/USDC tertua dari 1 Mei 2026.
   USDC dapat 1/4, SOL 3/4.
3. **Honeypot "unknown" = 0 poin untuk semua token**, termasuk token
   established yang risikonya sudah dikenal pasar.
4. **Check "unknown" (endpoint Analyst, 401 di Demo) hanya setengah poin**
   tanpa membedakan token established vs token baru.

## Perbaikan v3 (bobot pilar + ambang verdict TIDAK berubah)

### (a) Solana RPC sebagai ground truth otoritas — `src/lib/solana.ts` (baru)
- `getMintAuthorities(address)`: `getAccountInfo` encoding `jsonParsed`
  (tanpa key) ke `api.mainnet-beta.solana.com`, fallback
  `solana-rpc.publicnode.com`; timeout 6 detik per URL, cache 60 detik.
- Parse murni `parseMintAccount` (unit-testable): `mintAuthority` /
  `freezeAuthority` (base58 atau null), `programOwner` (`spl-token` /
  `spl-token-2022`), daftar extension Token-2022.
- Otoritas non-null dicek executable-nya via `getMultipleAccounts`
  (1 call): otoritas yang dipegang akun program = "program-held" (pass,
  bukan wallet). Gagal RPC → status error/unavailable → scoring fallback
  ke CoinGecko (analisis tidak pernah gagal karena RPC).
- Route `/api/analyze` memanggil RPC paralel dengan 8 call CoinGecko dan
  mengekspos `mintAuthorities` di respons JSON + `sources.rpcMint`.

### (b) Bukti established — `src/lib/scoring.ts` (tanpa hardcode nama token)
Semua gerbang harus lolos (dari data yang sudah ada):
`gt_verified = true` + GT Score ≥75 + ukuran (max mcap/FDV) ≥$500jt +
volume 24h ≥$100jt + holder ≥100rb + likuiditas ≥$100jt.
Yang didapat token established: mint/freeze aktif → setengah poin
(warning, 4/8 + 4/7); honeypot unknown → 5/10 (warning); check "unknown"
lain (locked, volatilitas, konsistensi, trader) → setengah poin +1.
Token yang gagal SATU gerbang saja tidak mendapat apa-apa dari jalur ini.

### (c) Pool-age dari pool tertua + red flag baru
- Umur pool = umur pool tertua (kapan token pertama kali punya pasar).
- Red flag kritis baru: **pool tertua <24 jam + likuiditas <$10rb** →
  AVOID. Ini yang menahan token pump.fun segar di AVOID setelah koreksi
  RPC (otoritasnya memang dicabut, tapi token 1 jam dengan liq $1,7rb
  tetap belum teruji). Red flag lama "mint+freeze aktif + liq <$10rb"
  kini memakai otoritas EFEKTIF (RPC bila ada) — tidak menyala bila RPC
  membuktikan otoritas dicabut.

### Yang DITOLAK (dicatat supaya tidak diulang)
- Hardcode nama/alamat token (SOL/USDC/BONK) di scoring — tidak terukur,
  tidak generalisasi, juri bisa cek token lain.
- Memberi poin penuh honeypot unknown ke semua token — merusak aturan
  "unknown ≠ aman" yang justru membedakan alat ini.
- Mengubah bobot pilar / ambang verdict — di luar mandat tugas.

## Temuan RPC (ground truth, 2 Des ~00:40 WIB, 2 RPC independen)

| Token | Program | Mint authority | Freeze authority |
|---|---|---|---|
| SOL (wSOL) | spl-token | dicabut (null) | dicabut (null) |
| USDC | spl-token | aktif — Circle `BJE5MMbq…` | aktif — Circle `7dGbd2QZ…` |
| BONK | spl-token | dicabut (null) | dicabut (null) |
| POPCAT | spl-token | dicabut (null) | dicabut (null) |
| BECKY (pump.fun) | spl-token-2022 (ext: metadataPointer, tokenMetadata) | dicabut (null) | dicabut (null) |
| BABY | spl-token | dicabut (null) | dicabut (null) |
| CAT (bukan bagian uji 6) | spl-token | AKTIF | dicabut (null) |

## Hasil uji lokal (sebelum push)

- `npm test` (vitest) — **31/31 LOLOS** (scoring 14 incl. 7 test v3 baru,
  solana 5 incl. regression test unwrap `{context, value}`, explain 6,
  watchlist 6). Angka test v3 (fixture dari data live): USDC-like SAFE
  ≥70, BONK-like 58 CAUTION, BECKY-like 45 + red flag → AVOID,
  BABY-like 43 AVOID.
- `npm run build` — **LOLOS**.
- Smoke test server lokal (`npm start -p 3101`): jalur RPC bekerja
  end-to-end — SOL `mintAuthorities.status: "ok"`, mint/freeze
  `revoked` → pass 8+7. (CoinGecko tanpa key di VM ini flaky/401,
  sesuai temuan v1 — verifikasi skor penuh dilakukan via live Vercel
  yang punya Demo key, lihat bawah.)
- Bug yang ketemu saat smoke test: `getAccountInfo` mengembalikan
  `{context, value}` — versi pertama kode salah mengurai seluruh
  `result` sebagai akun → RPC selalu "unavailable". Diperbaiki +
  regression test dengan fetch stub. Pelajaran: respons JSON-RPC
  selalu bungkus `result.context/value`; jangan asumsi bentuknya.

## Token uji 6 (dipilih 2 Des ~00:40 WIB, data live pra-v3)

| # | Token | Alasan | Baseline live pra-v3 |
|---|---|---|---|
| 1 | SOL `So111…11112` | Established | CAUTION 49 (Sec 9, Liq 21, Hold 6, Act 13), harga $73,38, gt 89,61 verif, top10 60,2% |
| 2 | USDC `EPjFW…TDt1v` | Established | CAUTION 50 (Sec 8, Liq 17, Hold 12, Act 13), harga $1,0008, gt 79,22 verif, top10 39,0% |
| 3 | BONK `DezXA…PB263` | Meme besar | AVOID 43 (Sec 6, Liq 16, Hold 9, Act 12), harga $0,00000218, gt 59,36 verif, top10 40,6%, liq $217rb |
| 4 | POPCAT `7GCih…W2hr` | Meme likuid menengah | CAUTION 49 (Sec 8, Liq 20, Hold 9, Act 12), harga $0,0284, mcap $27,8jt, liq $2,37jt, gt 84,00 verif |
| 5 | BECKY `5QezJ…fpump` | Pump.fun ~1 jam | AVOID 30 (Sec 2, Liq 7, Hold 10, Act 11), liq $1.692, 1 pool umur 1 jam, gt 21,82, red flag kritis mint+freeze aktif + liq <$10rb |
| 6 | BABY `Uuc6h…ppzWH` | Low-liq lama | AVOID 28 (Sec 5, Liq 13, Hold 8, Act 8), top pool $2.618 (<$5rb), pool tertua 2022, mcap $17rb, vol $31/hari, gt 47,01 |

Token yang dipertimbangkan lalu ditolak: WIF (alamat `EKpQGS…65zc`
mengembalikan 404 di semua endpoint onchain CoinGecko — tidak bisa
dipakai sebagai pembanding), CAT `3joMR…uSpse` (top pool CoinGecko
$25,8rb — bukan <$5rb, tidak memenuhi kriteria low-liq), DOG
`dog1v…N65u` / `21Cnr…pump` (top pool $96rb / $42,8rb — bukan <$5rb),
TRUMP `6p6xg…fGiPN` (likuiditas $4jt, bukan low-liq).

## Prediksi v3 (dari fixture test, sebelum verifikasi live)

| Token | Prediksi | Mekanisme |
|---|---|---|
| SOL | SAFE ~74 | RPC +15, honeypot +5, pool-age +1, uplift +4 |
| USDC | SAFE ~70 | established partial +8, honeypot +5, pool-age +3, uplift +4 |
| BONK | CAUTION ~58 | RPC +15 saja (bukan established: gt 59,36 <75) |
| POPCAT | CAUTION ~64 | RPC +15 saja (bukan established: mcap $27,8jt) |
| BECKY | AVOID (skor ~45 + red flag baru) | RPC +15, red flag lama cleared, red flag baru menyala |
| BABY | AVOID ~43 | RPC +15, red flag lama cleared, skor tetap <45 |

## Hasil verifikasi LIVE v3 (2 Des 2026 ~00:52 WIB, setelah push + auto-deploy Vercel)

Push: commit `f12a82b4bea11e1a1ce34dcf6d751af7883c7527` ("v3 calibration: ..."),
branch main. Sync record diperbarui. Deploy Vercel otomatis terverifikasi
live: respons `/api/analyze` mengandung field baru `mintAuthorities`
dengan `status: "ok"` untuk ke-6 token (RPC jalan dari Vercel).

| Token | Pra-v3 | v3 LIVE | Pilar v3 (Sec/Liq/Hold/Act) | Harga | Verdict |
|---|---|---|---|---|---|
| SOL | CAUTION 49 | **SAFE 74** | 29/23/7/15 | $73,38 | ✅ Sesuai prediksi (74) |
| USDC | CAUTION 50 | **SAFE 70** | 21/21/13/15 | $1,0013 | ✅ Sesuai prediksi (70, tepat di ambang) |
| BONK | AVOID 43 | **CAUTION 58** | 21/16/9/12 | $0,00000219 | ⚠️ DEVIASI dari target (lihat bawah) |
| POPCAT | CAUTION 49 | **CAUTION 64** | 23/20/9/12 | $0,0285 | ✅ Wajar untuk meme menengah |
| BECKY | AVOID 30 | **AVOID 44** | 17/9/10/8 | $0,00000213 | ✅ AVOID (skor <45 DAN red flag baru) |
| BABY | AVOID 28 | **AVOID 43** | 20/10/5/8 | $0,00000171 | ✅ Sesuai prediksi (43) |

Detail per token (live):
- **SOL**: honeypot unknown + established 5/10, mint/freeze RPC revoked
  8+7, gt 89,61 → 9/10, pool-age (pool tertua 214,7 hari) 4/4, locked
  + established 4/6, volatilitas/konsistensi/trader + established 5/7,
  4/5, 3/4. Top10 60,29% tetap 0/10 (tidak disentuh). Tanpa red flag.
- **USDC**: mint/freeze aktif (Circle, RPC) + established 4+4, honeypot
  unknown + established 5/10, gt 79,22 → 8/10, pool-age 4/4, locked 4/6,
  volatilitas/konsistensi/trader + established 5/7, 4/5, 3/4. Top10
  38,08% → 6/10. Tanpa red flag. Skor 70 = tepat di ambang SAFE.
- **BONK**: mint/freeze RPC revoked 8+7 (CoinGecko salah), gt 59,36 →
  6/10, honeypot unknown TETAP 0/10 (bukan established), locked 3/6,
  volatilitas/konsistensi/trader 4/7, 3/5, 2/4 (tanpa uplift). Top10
  40,59% → 3/10, liq $217.690 → 6/10. Tanpa red flag.
- **POPCAT**: mint/freeze RPC revoked 8+7, gt 84,00 → 8/10, honeypot
  unknown tetap 0/10 (bukan established: mcap $27,9jt), liq $2,37jt →
  10/10, pool-age 4/4. Tanpa red flag.
- **BECKY**: mint/freeze RPC revoked 8+7 (Token-2022, ext
  metadataPointer + tokenMetadata), gt 21,82 → 2/10, honeypot unknown
  0/10, liq $1.692,68 → 0/10, pool-age 1 jam → 1/4, vol-liq 1,33x →
  5/5, activity $2.246 → 1/8. Skor live 44 (bukan 45 seperti fixture —
  data volume live masuk sehingga activity 1/8 bukan unknown 4/8).
  Red flag kritis baru menyala: "Pool < 24 jam + likuiditas <$10rb".
  AVOID lewat skor DAN red flag.
- **BABY**: mint/freeze RPC revoked 8+7, gt 47,01 → 5/10, honeypot
  unknown 0/10, liq $2.617,68 → 0/10, pool-age (tertua 1.678,3 hari)
  4/4, top10 60,51% → 0/10, activity $31,39 → 1/8. Tanpa red flag
  (red flag lama tidak menyala karena RPC membuktikan otoritas dicabut).
  AVOID lewat skor 43 <45.

### DEVIASI yang dilaporkan apa adanya: BONK 58 CAUTION (target: AVOID/CAUTION bawah)

BONK naik 43 → 58 HANYA karena koreksi data on-chain: CoinGecko
melaporkan mint/freeze BONK "masih aktif", tetapi 2 RPC independen +
RPC live dari Vercel semuanya membuktikan kedua otoritas BONK SUDAH
dicabut (mintAuthorityOption = 0, freezeAuthorityOption = 0). Memberi
0 poin untuk otoritas yang tidak ada sama dengan menghukum token
berdasarkan data yang salah — jadi +15 poin itu kebenaran on-chain,
bukan pelonggaran rubrik. BONK tetap jauh dari SAFE: honeypot unknown
0/10, top10 40,6% → 3/10, likuiditas $217rb → 6/10, GT 59,36 → 6/10.
58 adalah CAUTION tengah — bukan "bawah". Bila parent ingin BONK tetap
di bawah 55, itu butuh perubahan aturan (mis. penalti top10 lebih keras
atau ambang CAUTION bawah) — bukan sesuatu yang saya ubah diam-diam di
v3 ini.

### Sisa v3

- Video demo ≤3 menit + screenshot/GIF (butuh rekam dari live demo
  yang sekarang sudah ber-data).
- Form klaim Analyst (tally.so/r/4arjxO, tenggat 12 Des 23:59 UTC) —
  bila key Analyst tiba, ganti `COINGECKO_API_TYPE` ke `pro` di Vercel;
  OHLCV/top_holders/holders_chart akan terisi dan skor token established
  naik lebih jauh (check unknown jadi terukur).
- Submit track AI Agents target 13 Des 2026.
