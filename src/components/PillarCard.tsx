import type { Check, PillarName } from "@/lib/scoring";

const PILLAR_DESC: Record<PillarName, string> = {
  Security: "Honeypot, mint/freeze authority, GT Score.",
  Liquidity: "Likuiditas pool, locked %, rasio volume, umur pool.",
  Holders: "Konsentrasi top holder, jumlah & tren holder.",
  Activity: "Volume, transaksi, volatilitas, konsistensi.",
};

export default function PillarCard({ name, points, maxPoints, checks }: {
  name: PillarName;
  points: number;
  maxPoints: number;
  checks: Check[];
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-baseline justify-between">
        <h3 className="text-lg font-bold text-slate-900">{name}</h3>
        <span className="text-lg font-bold text-slate-900">
          {points}
          <span className="text-sm font-normal text-slate-500"> / {maxPoints}</span>
        </span>
      </div>
      <p className="mt-1 text-sm text-slate-600">{PILLAR_DESC[name]}</p>
      <div className="mt-3 h-2 rounded-full bg-slate-200">
        <div
          className="h-2 rounded-full bg-slate-900"
          style={{ width: `${maxPoints > 0 ? (points / maxPoints) * 100 : 0}%` }}
        />
      </div>
      <ul className="mt-4 space-y-2">
        {checks.map((c) => (
          <li key={c.id} className="text-sm">
            <span
              className={
                c.status === "pass"
                  ? "text-green-600"
                  : c.status === "fail"
                    ? "text-red-600"
                    : c.status === "warning"
                      ? "text-amber-600"
                      : "text-slate-500"
              }
            >
              {c.status === "pass" ? "✓" : c.status === "fail" ? "✕" : c.status === "warning" ? "!" : "?"}
            </span>{" "}
            <span className="font-medium text-slate-800">{c.label}</span>{" "}
            <span className="text-slate-500">
              — {c.points}/{c.maxPoints} · {c.rawValue}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
