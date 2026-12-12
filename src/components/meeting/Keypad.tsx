"use client";

import { useEffect, useRef, useState } from "react";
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
  busy = false,
  error = false,
}: {
  initial?: Partial<EntryFields>;
  memberName: string;
  onSubmit: (f: Partial<EntryFields>) => void;
  onCancel: () => void;
  busy?: boolean;
  error?: boolean;
}) {
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(FIELDS.map((f) => [f.key, initial && initial[f.key] ? String(initial[f.key]) : ""])),
  );
  const [absent, setAbsent] = useState(!!initial?.absent);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (absent) return onSubmit({ absent: true });
    const out: Partial<EntryFields> = {};
    for (const f of FIELDS) out[f.key] = Math.max(0, parseInt(vals[f.key].replace(/\D/g, "") || "0", 10));
    onSubmit(out);
  }

  // a real modal: focus goes in (first amount field), stays in (showModal makes the page inert),
  // Esc cancels, and focus returns to whatever opened it
  const dialogRef = useRef<HTMLDialogElement>(null);
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef(onCancel);
  useEffect(() => {
    cancelRef.current = onCancel;
  }, [onCancel]);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const d = dialogRef.current;
    if (d && !d.open) d.showModal();
    firstFieldRef.current?.focus();
    const onCancelEvent = (e: Event) => {
      e.preventDefault();
      cancelRef.current();
    };
    d?.addEventListener("cancel", onCancelEvent);
    return () => {
      d?.removeEventListener("cancel", onCancelEvent);
      if (d?.open) d.close();
      if (opener && opener.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog ref={dialogRef} className="keypad" aria-label="Keypad">
      <form onSubmit={submit} className="p-4">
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
                ref={f.key === "savings" ? firstFieldRef : undefined}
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
        {error && (
          <p role="alert" className="mt-3 text-sm font-semibold text-warn">
            <Bi hi="कुछ गड़बड़ हुई, दोबारा दबाइए" en="Something went wrong, try again" />
          </p>
        )}
        <button type="submit" disabled={busy} aria-busy={busy} className="btn btn-primary on-dark mt-4 w-full !min-h-16 text-lg">
          {busy ? <Bi hi="समझ रहे हैं…" en="Working…" /> : <Bi hi="आगे, पढ़कर सुनाओ" en="Continue: read it back" />}
        </button>
      </form>
    </dialog>
  );
}
