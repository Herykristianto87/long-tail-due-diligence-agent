"use client";

export interface Candle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

// Grafik garis sederhana (SVG, tanpa dependensi eksternal) dari OHLCV:
// garis harga close + bar volume di bawah.
export default function PriceChart({ candles, title }: { candles: Candle[]; title: string }) {
  if (!candles || candles.length < 2) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-lg font-bold text-slate-900">{title}</h3>
        <p className="mt-2 text-sm text-slate-600">
          Data grafik tidak tersedia — endpoint OHLCV butuh plan Analyst. Di mode Demo bagian ini degrade dengan jujur.
        </p>
      </div>
    );
  }
  const closes = candles.map((c) => c.c);
  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const range = max - min || 1;
  const W = 640;
  const H = 180;
  const pts = closes
    .map((v, i) => `${((i / (closes.length - 1)) * W).toFixed(1)},${(H - ((v - min) / range) * (H - 10) - 5).toFixed(1)}`)
    .join(" ");
  const first = closes[0];
  const last = closes[closes.length - 1];
  const up = last >= first;
  const maxVol = Math.max(...candles.map((c) => c.v), 1);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="text-lg font-bold text-slate-900">{title}</h3>
      <p className="text-sm text-slate-600">
        {candles.length} candle · {up ? "naik" : "turun"} {(((last - first) / first) * 100).toFixed(2)}% dalam periode
        ini · Data by CoinGecko API
      </p>
      <svg viewBox={`0 0 ${W} ${H + 40}`} className="mt-3 w-full">
        <polyline points={pts} fill="none" stroke={up ? "#16a34a" : "#dc2626"} strokeWidth="2" />
        {candles.map((c, i) => {
          const x = (i / (candles.length - 1)) * W;
          const h = (c.v / maxVol) * 30;
          return <rect key={i} x={x - 1.5} y={H + 40 - h} width="3" height={h} fill="#cbd5e1" />;
        })}
      </svg>
      <p className="text-xs text-slate-500">
        Rendah ${min.toLocaleString("en-US", { maximumFractionDigits: 6 })} · Tinggi $
        {max.toLocaleString("en-US", { maximumFractionDigits: 6 })}
      </p>
    </div>
  );
}
