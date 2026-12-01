import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Solana Token Due-Diligence Agent",
  description:
    "Paste alamat token Solana → verdict SAFE / CAUTION / AVOID + skor 0-100 dari data CoinGecko API. Setiap angka tertelusur ke endpoint + waktu fetch.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
            <a href="/" className="text-lg font-extrabold text-slate-900">
              Due-Diligence Agent <span className="text-sm font-normal text-slate-500">· Solana × CoinGecko</span>
            </a>
            <nav className="flex items-center gap-2">
              <a href="/watchlist" className="rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-700">
                Watchlist
              </a>
              <span className="hidden rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 sm:inline">
                Long Tail Hackathon · AI Agents
              </span>
            </nav>
          </div>
        </header>
        <main className="mx-auto min-h-[70vh] max-w-5xl px-4 py-8">{children}</main>
        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto max-w-5xl px-4 py-6 text-sm text-slate-600">
            <p>
              Data by <a className="font-semibold text-slate-900 underline" href="https://www.coingecko.com/en/api">CoinGecko API</a>.
              Verdict ini adalah skor risiko berbasis data pasar dan metadata onchain, bukan saran investasi. Token bisa
              tetap merugikan meski skor SAFE.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Dibangun selama hackathon Long Tail (1–15 Des 2026). Tidak ada wallet connect, tidak ada transaksi, tidak
              ada saran beli/jual.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
