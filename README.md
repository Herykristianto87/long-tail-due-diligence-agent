# Solana Token Due-Diligence Agent

> Paste alamat token Solana → verdict **SAFE / CAUTION / AVOID** + skor 0–100 dari rubrik terbuka. Setiap angka tertelusur ke endpoint CoinGecko + waktu fetch-nya.

**Track:** Long Tail Hackathon — AI Agents with CoinGecko Data (Superteam Earn × CoinGecko API, Solana)
**Build window:** 1–15 Des 2026 · **Hasil:** 22 Des 2026
**Live demo:** _(diisi setelah deploy Vercel — URL demo untuk juri)_
**Video demo (≤3 menit):** _(diisi setelah rekam)_

## Konsep

Alat audit token, bukan chatbot pasar. Inputnya alamat **token** Solana (mint address), bukan wallet. Outputnya verdict terstruktur dari rubrik yang dipublikasikan — deterministik dulu, tanpa LLM. Berfungsi penuh tanpa key LLM; narasi "why did it move?" memakai template deterministik dari angka yang sudah ada.

Yang membedakan dari recipe reference market-agent (Builder Kit): market-agent menjawab pertanyaan bebas tentang wallet apa pun dan butuh key model AI user; entry ini menganalisis token, memberi verdict + skor dengan ambang yang dipublikasikan, dan punya mode monitor + atribusi pergerakan. Tidak ada layout, copy, proxy, atau kode dari Builder Kit yang dipakai — semua fetch + scoring ditulis dari nol.

## How CoinGecko API is used

Semua call CoinGecko hanya dari server (API route Next.js). Key tidak pernah ke browser. Cache server-side 60 detik per (endpoint + alamat), timeout 8 detik per call, retry backoff eksponensial untuk 429/5xx. Satu analisis lengkap ≈ 8 call. Polling monitor hanya memakai `token_price` (1 call/token/cek).

| Endpoint | Dipakai untuk |
|---|---|
| `GET /onchain/simple/networks/solana/token_price/{addresses}` | Harga live, 24h change, market cap, volume 24h, total reserve — juga untuk polling murah (`/api/price`) |
| `GET /onchain/networks/solana/tokens/{address}` | Data pasar token: harga, FDV, market cap, supply, reserve, volume, transaksi buy/sell |
| `GET /onchain/networks/solana/tokens/{address}/info` | **Inti keamanan:** `gt_score`, `gt_verified`, `mint_authority`, `freeze_authority`, `is_honeypot`, holder count + distribusi, launchpad/bonding curve |
| `GET /onchain/networks/solana/tokens/{address}/pools` | Top pools: DEX, likuiditas, volume, umur pool — pilih pool paling likuid |
| `GET /onchain/networks/solana/tokens/{token_address}/ohlcv/{timeframe}` | Grafik harga (day/hour) + volatilitas + konsistensi candle — **Analyst ke atas, degrade di Demo** |
| `GET /onchain/networks/solana/tokens/{address}/top_holders` | Top holders (maks 40, Solana) — **Analyst ke atas, degrade di Demo** |
| `GET /onchain/networks/solana/tokens/{token_address}/holders_chart?days=7` | Tren jumlah holder — **Analyst ke atas, degrade di Demo** |
| `GET /simple/price?ids=solana` | Benchmark SOL untuk "why did it move?" (token ikut pasar atau bergerak sendiri) |

Mode Demo vs Pro diatur `COINGECKO_API_TYPE` di `.env`. Tanpa key, aplikasi paksa mode Demo (tanpa header). Endpoint Analyst yang 403 ditampilkan sebagai "data tidak tersedia" dan skor dihitung dari yang ada — verdict tidak pernah diblokir menunggu key.

## How Solana is used

- Input: alamat mint SPL token Solana (base58, 32–44 karakter, divalidasi di `src/lib/validate.ts`).
- Data DEX Solana (Raydium, Orca, PumpSwap, dll.) lewat GeckoTerminal / CoinGecko Onchain — pool, likuiditas, reserve, volume.
- Benchmark SOL sebagai pembanding pergerakan pasar.
- Tidak ada wallet connect, tidak ada transaksi, tidak ada signing di v1. Itu sengaja: ini alat baca data, bukan alat trading.

## How the verdict works

Total 100 poin — **Security 35 / Liquidity 25 / Holders 20 / Activity 20**. Detail lengkap ada di `src/lib/scoring.ts` (murni, unit-testable) dan diringkas di landing page.

| Pilar | Check utama |
|---|---|
| Security (35) | Honeypot 10 · mint authority 8 · freeze authority 7 · GT Score 10 |
| Liquidity (25) | Likuiditas pool utama 10 · locked % 6 · rasio vol/liq 5 · umur & jumlah pool 4 |
| Holders (20) | Top 10 % supply 10 · holder count + tren 6 · konsentrasi top holder 4 |
| Activity (20) | Volume & txns 24h 8 · volatilitas 7 hari 7 · konsistensi candle 5 |

**Verdict:** SAFE 70–100 tanpa red flag · CAUTION 45–69 atau 1 red flag non-kritis · AVOID &lt;45 atau red flag kritis. **Red flag kritis mengalahkan skor:** `is_honeypot = yes`; mint + freeze masih aktif + likuiditas &lt;$10rb; top 10 &gt;70% + likuiditas rendah; pool &lt;24 jam + locked 0%.

**Aturan jujur:** `is_honeypot = "unknown"` → 0 poin + label "belum terverifikasi", BUKAN dianggap aman. Data yang tidak tersedia (endpoint Analyst di mode Demo) diberi setengah poin check + status "unknown" dan dicatat di UI sebagai degrade — kecuali honeypot unknown yang tetap 0. Token tanpa data CoinGecko sama sekali → verdict `INSUFFICIENT_DATA`, bukan error.

**Kalibrasi:** rubrik diuji ke token yang hasilnya sudah diketahui (SOL, USDC, BONK harus SAFE/CAUTION atas). Lihat `tests/scoring.test.ts` dan `BUILD-NOTES.md`.

**"Why did it move?"** (`src/lib/explain.ts` + `POST /api/explain` + kartu `WhyMovedCard` di halaman verdict): membandingkan snapshot sebelum vs sesudah dari data yang SUDAH diambil — volume, likuiditas, holder, dan SOL sebagai benchmark. Output 3–5 bullet dengan angka + sumber + confidence. Bila tidak ada data yang menjelaskan gerakan, tulis itu apa adanya ("tidak dapat ditentukan"). Tidak pernah mengarang berita/tweet/alasan eksternal. LLM (Gemini, opsional) hanya merangkai kalimat dari bullet yang ada. Jendela pergerakan: 1 jam bila data h1 tersedia, fallback ke 24 jam bila tidak (terverifikasi: `/simple/price` tidak mengembalikan perubahan 1 jam, dan `price_change h1` sering null di mode Demo). Tanpa `before` dari client, harga awal jendela direkonstruksi dari `price_change` CoinGecko; likuiditas & holder awal jendela dinyatakan tidak tersedia, bukan ditebak.

## Watchlist / monitor (v2)

Halaman `/watchlist` + tombol "Pantau token ini" di halaman verdict (maks 10 token). Polling `GET /api/price` tiap 60 detik saat halaman terbuka. Alert in-app: harga ±10% atau likuiditas turun &gt;20% **sejak token ditambahkan** (baseline saat ditambahkan, tersimpan di localStorage). Jujur soal batas: jendela "dalam 1 jam" belum didukung v2 karena butuh snapshot server berkala — label di UI memakai "sejak ditambahkan", bukan "dalam 1 jam". Watchlist disimpan lokal di browser (localStorage `dd-agent-watchlist-v1`) — tidak sinkron antar perangkat, tidak ada akun.

## Setup

```bash
git clone <repo>
cd long-tail-due-diligence-agent
npm install
cp .env.example .env
# isi COINGECKO_API_KEY di .env (jangan pernah commit key asli)
# COINGECKO_API_TYPE=demo bila key Analyst belum tiba, =pro bila sudah
npm run dev
# buka http://localhost:3000
```

Build produksi: `npm run build` lalu `npm start`. Test rubrik: `npm test` (vitest).

## Screenshots

_(2–4 screenshot/GIF: verdict, chart, holders, monitor — diisi saat polish)_

## Attribution

Data by [CoinGecko API](https://www.coingecko.com/en/api) — atribusi ditampilkan di footer, bawah verdict, dan setiap tempat data muncul, mengikuti attribution guide CoinGecko.

## Limitations (jujur)

- Data holder/security berstatus **Beta** di CoinGecko; `is_honeypot` bisa `"unknown"`.
- Metadata token (nama, deskripsi, sosial) tidak tervalidasi kecuali `gt_verified: true` — jangan jadikan deskripsi sebagai fakta.
- Verdict adalah skor risiko berbasis data pasar + metadata onchain, **bukan saran investasi dan bukan audit smart contract formal**.
- Mode Demo: OHLCV, top holders, dan holders chart tidak tersedia (butuh Analyst) — bagian itu degrade dengan label jelas.
- Watchlist v2 lokal (localStorage) — tidak sinkron antar perangkat; alert memakai baseline saat ditambahkan, bukan jendela 1 jam.
- Rate limit Demo diasumsikan konservatif 30 req/menit, 10.000 kredit/bulan.

## What was built since 1 Dec

Repo ini baru, dibangun selama hackathon Long Tail (mulai 1 Des 2026). Tidak ada kode lama, tidak ada fork template. Rencana riset: `../research-plan.md` (di luar repo).

## Out of scope v1

Wallet connect, multi-chain, berita/sentimen, email alert, Redis/Upstash, WebSocket CoinGecko, auth/login. Video demo menyusul setelah v2 ini stabil. Snapshot server berkala (cron 15 menit) untuk alert jendela 1 jam — direncanakan, belum dibangun.
