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
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-scrim" role="dialog" aria-modal="true" aria-label="Keypad">
      <form onSubmit={submit} className="max-h-[92dvh] w-full max-w-[480px] overflow-y-auto rounded-t-[var(--radius-card)] border-t-2 border-green-deep bg-paper p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg text-green-dark">
            <span className="block font-display text-xl">{memberName}</span>
            <Bi hi="रकम भरिए" en="Enter amounts (₹)" className="block text-base font-semibold" />
          </h2>
          <button type="button" onClick={onCancel} className="btn btn-danger-ghost !min-h-12 !px-4" aria-label="बंद करें / Close">
            ✕
          </button>
        </div>
        <label className="mb-3 flex min-h-14 items-center gap-3 border-y border-line px-1">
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
                className="mtg-input mt-1 w-full text-right font-display !text-2xl tabular-nums disabled:cursor-not-allowed"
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
