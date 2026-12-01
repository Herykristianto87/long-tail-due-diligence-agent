import type { PillarScore, RedFlag, Verdict } from "@/lib/scoring";

const VERDICT_STYLE: Record<Verdict, { bg: string; text: string; label: string; desc: string }> = {
  SAFE: {
    bg: "bg-green-600",
    text: "text-green-700",
    label: "SAFE",
    desc: "Tidak ada red flag kritis. Tetap bukan saran investasi — token bisa tetap merugikan.",
  },
  CAUTION: {
    bg: "bg-amber-500",
    text: "text-amber-700",
    label: "CAUTION",
    desc: "Ada peringatan atau satu red flag non-kritis. Periksa check yang gagal di bawah.",
  },
  AVOID: {
    bg: "bg-red-600",
    text: "text-red-700",
    label: "AVOID",
    desc: "Red flag kritis atau skor di bawah 45. Risiko tinggi — jangan abaikan check yang gagal.",
  },
  INSUFFICIENT_DATA: {
    bg: "bg-slate-500",
    text: "text-slate-700",
    label: "DATA TIDAK CUKUP",
    desc: "CoinGecko belum punya data untuk token ini. Bukan verdict aman maupun berbahaya.",
  },
};

export default function VerdictCard({
  verdict,
  score,
  pillars,
  redFlags,
  name,
  symbol,
  priceUsd,
  priceChange24hPct,
}: {
  verdict: Verdict;
  score: number | null;
  pillars: PillarScore[];
  redFlags: RedFlag[];
  name: string | null;
  symbol: string | null;
  priceUsd: number | null;
  priceChange24hPct: number | null;
}) {
  const s = VERDICT_STYLE[verdict];
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            {name ?? "Token tidak bernama"} {symbol ? <span className="text-slate-500">({symbol})</span> : null}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Harga: {priceUsd !== null ? `$${priceUsd.toLocaleString("en-US", { maximumFractionDigits: 6 })}` : "—"}
            {priceChange24hPct !== null ? (
              <span className={priceChange24hPct >= 0 ? "text-green-600" : "text-red-600"}>
                {" "}
                ({priceChange24hPct >= 0 ? "+" : ""}
                {priceChange24hPct.toFixed(2)}% / 24j)
              </span>
            ) : null}
          </p>
        </div>
        <div className="text-right">
          <div className={`inline-block rounded-full px-4 py-1.5 text-lg font-bold text-white ${s.bg}`}>{s.label}</div>
          <div className="mt-2 text-4xl font-extrabold text-slate-900">
            {score !== null ? score : "—"}
            <span className="text-lg font-normal text-slate-500"> / 100</span>
          </div>
        </div>
      </div>

      <p className={`mt-4 text-sm font-medium ${s.text}`}>{s.desc}</p>

      {redFlags.length > 0 ? (
        <div className="mt-4 rounded-lg bg-red-50 border border-red-200 p-3">
          <p className="text-sm font-bold text-red-800">Red flag ({redFlags.length})</p>
          <ul className="mt-1 list-disc pl-5 text-sm text-red-700">
            {redFlags.map((f, i) => (
              <li key={i}>
                <strong>{f.severity === "critical" ? "Kritis" : "Peringatan"}:</strong> {f.label} — {f.detail}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {pillars.map((p) => (
          <div key={p.name} className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{p.name}</p>
            <p className="mt-1 text-xl font-bold text-slate-900">
              {p.points}
              <span className="text-sm font-normal text-slate-500"> / {p.maxPoints}</span>
            </p>
            <div className="mt-2 h-2 rounded-full bg-slate-200">
              <div
                className="h-2 rounded-full bg-slate-900"
                style={{ width: `${p.maxPoints > 0 ? (p.points / p.maxPoints) * 100 : 0}%` }}
              />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-slate-500">
        Verdict ini adalah skor risiko berbasis data pasar dan metadata onchain, bukan saran investasi. Data by
        CoinGecko API.
      </p>
    </div>
  );
}
