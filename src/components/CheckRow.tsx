"use client";

import { useState } from "react";
import type { Check } from "@/lib/scoring";

const STATUS_LABEL: Record<Check["status"], { text: string; cls: string }> = {
  pass: { text: "Lolos", cls: "bg-green-100 text-green-800" },
  warning: { text: "Peringatan", cls: "bg-amber-100 text-amber-800" },
  fail: { text: "Gagal", cls: "bg-red-100 text-red-800" },
  unknown: { text: "Tidak tersedia", cls: "bg-slate-100 text-slate-700" },
};

export default function CheckRow({ check }: { check: Check }) {
  const [open, setOpen] = useState(false);
  const s = STATUS_LABEL[check.status];
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-3 text-left">
        <span className="text-sm font-medium text-slate-900">
          {check.label} <span className="font-normal text-slate-500">— {check.rawValue}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.cls}`}>{s.text}</span>
          <span className="text-sm font-bold text-slate-900">
            {check.points}/{check.maxPoints}
          </span>
          <span className="text-slate-400">{open ? "▾" : "▸"}</span>
        </span>
      </button>
      {open ? (
        <div className="mt-2 border-t border-slate-100 pt-2 text-sm text-slate-600">
          <p>{check.detail}</p>
          <p className="mt-1 text-xs text-slate-500">
            Sumber: <code className="rounded bg-slate-100 px-1">{check.source}</code>
          </p>
          <p className="text-xs text-slate-500">Waktu fetch (UTC): {check.fetchedAt}</p>
        </div>
      ) : null}
    </div>
  );
}
