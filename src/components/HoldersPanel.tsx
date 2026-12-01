export default function HoldersPanel({
  holderCount,
  distribution,
  topHolders,
  holdersChart,
}: {
  holderCount: number | null;
  distribution: Record<string, number | null> | null;
  topHolders: { address: string | null; amount: number | null; percentage: number | null; valueUsd: number | null }[];
  holdersChart: { t: number; n: number }[];
}) {
  const distEntries = distribution
    ? Object.entries(distribution).filter(([, v]) => v !== null && v !== undefined)
    : [];
  const chart = holdersChart ?? [];
  const trend =
    chart.length >= 2 && chart[0].n > 0 ? ((chart[chart.length - 1].n - chart[0].n) / chart[0].n) * 100 : null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="text-lg font-bold text-slate-900">Holder</h3>
      <p className="text-sm text-slate-600">
        Jumlah holder: {holderCount !== null ? holderCount.toLocaleString("en-US") : "tidak tersedia"}
        {trend !== null ? ` · tren 7 hari: ${trend >= 0 ? "+" : ""}${trend.toFixed(1)}%` : ""}
      </p>

      {distEntries.length > 0 ? (
        <div className="mt-4 space-y-2">
          {distEntries.map(([k, v]) => (
            <div key={k}>
              <div className="flex justify-between text-sm">
                <span className="text-slate-700">{k.replace(/_/g, " ")}</span>
                <span className="font-semibold text-slate-900">{v}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-200">
                <div className="h-2 rounded-full bg-slate-900" style={{ width: `${Math.min(100, v ?? 0)}%` }} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-sm text-slate-600">
          Distribusi holder tidak tersedia — data holder berstatus Beta di CoinGecko dan endpoint top_holders butuh plan
          Analyst.
        </p>
      )}

      {topHolders.length > 0 ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500">
                <th className="py-1 pr-2">#</th>
                <th className="py-1 pr-2">Alamat</th>
                <th className="py-1 pr-2 text-right">% Supply</th>
                <th className="py-1 text-right">Nilai (USD)</th>
              </tr>
            </thead>
            <tbody>
              {topHolders.map((h, i) => (
                <tr key={i} className="border-t border-slate-100">
                  <td className="py-1 pr-2">{i + 1}</td>
                  <td className="py-1 pr-2 font-mono text-xs">
                    {h.address ? `${h.address.slice(0, 6)}…${h.address.slice(-4)}` : "—"}
                  </td>
                  <td className="py-1 pr-2 text-right">{h.percentage !== null ? `${h.percentage.toFixed(2)}%` : "—"}</td>
                  <td className="py-1 text-right">
                    {h.valueUsd !== null ? `$${h.valueUsd.toLocaleString("en-US")}` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <p className="mt-3 text-xs text-slate-500">Data by CoinGecko API.</p>
    </div>
  );
}
