import { Bi, Rupees } from "@/components/Bi";
import type { PreviewResult } from "@/lib/service";

const FIELD_LABELS = [
  { key: "savings", hi: "बचत", en: "Savings" },
  { key: "instalment", hi: "किस्त", en: "Instalment" },
  { key: "interest", hi: "ब्याज", en: "Interest" },
  { key: "fine", hi: "जुर्माना", en: "Fine" },
  { key: "loanRequest", hi: "लोन माँग", en: "Loan request" },
] as const;

/** The parsed entry: fields, projected balances, warnings, and the exact sentence that is read back. */
export function EntryCard({ preview }: { preview: PreviewResult }) {
  const f = preview.fields;
  if (!f) return null;
  const parts = FIELD_LABELS.filter((l) => f[l.key] > 0);
  return (
    <section className="card mb-3 border-2 border-green-deep p-3" aria-label="Entry card">
      {f.absent ? (
        <p className="rounded-xl bg-cream-2 p-3 text-center text-lg font-bold">
          आज अनुपस्थित<span className="en">Absent today</span>
        </p>
      ) : parts.length === 0 ? (
        <p className="rounded-xl bg-cream-2 p-3 text-center font-bold">
          कुछ जमा नहीं<span className="en">Nothing deposited</span>
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-2">
          {parts.map((l) => (
            <li key={l.key} className="rounded-xl bg-green-soft px-3 py-2">
              <Bi hi={l.hi} en={l.en} />
              <div className="text-xl font-bold text-green-dark">
                <Rupees n={f[l.key]} />
              </div>
            </li>
          ))}
        </ul>
      )}

      {preview.projected && !f.absent && (
        <p className="mt-3 flex justify-between gap-2 rounded-xl border border-line px-3 py-2 text-sm">
          <span>
            नई कुल बचत <b className="text-green-deep"><Rupees n={preview.projected.savings} /></b>
            <span className="en">New total savings</span>
          </span>
          <span className="text-right">
            बाकी लोन <b className="text-warn"><Rupees n={preview.projected.loanLeft} /></b>
            <span className="en">Loan left</span>
          </span>
        </p>
      )}

      {preview.warningTexts.length > 0 && (
        <ul className="mt-3 space-y-2" aria-label="Warnings">
          {preview.warningTexts.map((w, i) => (
            <li key={i} className="rounded-xl border border-warn bg-warn-soft px-3 py-2 text-sm font-semibold text-warn">
              ⚠ {w.hi}
              <span className="en !text-warn opacity-80">{w.en}</span>
            </li>
          ))}
        </ul>
      )}

      {preview.readback && (
        <p className="mt-3 rounded-xl bg-cream px-3 py-2 text-base leading-relaxed" aria-label="Read-back text">
          🔊 {preview.readback.text}
        </p>
      )}
    </section>
  );
}
