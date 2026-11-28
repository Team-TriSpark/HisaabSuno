"use client";

import { useState } from "react";
import { Bi } from "@/components/Bi";
import type { EntryFields } from "@/lib/types";

const FIELDS = [
  { key: "savings", hi: "बचत", en: "Savings" },
  { key: "instalment", hi: "किस्त", en: "Instalment" },
  { key: "interest", hi: "ब्याज", en: "Interest" },
  { key: "fine", hi: "जुर्माना", en: "Fine" },
  { key: "loanRequest", hi: "लोन माँग", en: "Loan request" },
] as const;

/** Number keypad sheet: the fallback after 2 failed recognitions. Whole rupees only. */
export function Keypad({
  initial,
  memberName,
  onSubmit,
  onCancel,
}: {
  initial?: Partial<EntryFields>;
  memberName: string;
  onSubmit: (f: Partial<EntryFields>) => void;
  onCancel: () => void;
}) {
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(FIELDS.map((f) => [f.key, initial && initial[f.key] ? String(initial[f.key]) : ""])),
  );
  const [absent, setAbsent] = useState(!!initial?.absent);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (absent) return onSubmit({ absent: true });
    const out: Partial<EntryFields> = {};
    for (const f of FIELDS) out[f.key] = Math.max(0, parseInt(vals[f.key].replace(/\D/g, "") || "0", 10));
    onSubmit(out);
  }

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40" role="dialog" aria-modal="true" aria-label="Keypad">
      <form onSubmit={submit} className="max-h-[92dvh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-paper p-4 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-green-dark">
            {memberName} · <Bi hi="रकम भरिए" en="Enter amounts (₹)" />
          </h2>
          <button type="button" onClick={onCancel} className="btn btn-danger-ghost !min-h-12 !px-4" aria-label="बंद करें / Close">
            ✕
          </button>
        </div>
        <label className="mb-3 flex min-h-14 items-center gap-3 rounded-xl border-2 border-line px-3">
          <input type="checkbox" checked={absent} onChange={(e) => setAbsent(e.target.checked)} className="h-6 w-6 accent-green-deep" />
          <Bi hi="आज अनुपस्थित" en="Absent today" />
        </label>
        <div className={`grid grid-cols-2 gap-3 ${absent ? "opacity-40" : ""}`}>
          {FIELDS.map((f) => (
            <label key={f.key} className="block">
              <Bi hi={f.hi} en={f.en} className="text-sm font-semibold" />
              <input
                inputMode="numeric"
                pattern="[0-9]*"
                disabled={absent}
                value={vals[f.key]}
                onChange={(e) => setVals({ ...vals, [f.key]: e.target.value.replace(/\D/g, "").slice(0, 7) })}
                placeholder="0"
                className="mt-1 min-h-14 w-full rounded-xl border-2 border-line bg-white px-3 text-right text-2xl font-bold tabular-nums"
              />
            </label>
          ))}
        </div>
        <button type="submit" className="btn btn-primary on-dark mt-4 w-full !min-h-16 text-lg">
          <Bi hi="आगे, पढ़कर सुनाओ" en="Continue: read it back" />
        </button>
      </form>
    </div>
  );
}
