import { Bi, Rupees } from "@/components/Bi";
import { SpeakerIcon, WarnIcon } from "@/components/Icons";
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
    <section className="slip" aria-label="Entry card">
      {f.absent ? (
        <p className="slip-empty">
          आज अनुपस्थित<span className="en" lang="en">Absent today</span>
        </p>
      ) : parts.length === 0 ? (
        <p className="slip-empty">
          कुछ जमा नहीं<span className="en" lang="en">Nothing deposited</span>
        </p>
      ) : (
        <ul className="slip-lines">
          {parts.map((l) => (
            <li key={l.key} className="slip-line">
              <Bi hi={l.hi} en={l.en} className="font-semibold" />
              <Rupees n={f[l.key]} className="amt" />
            </li>
          ))}
        </ul>
      )}

      {preview.projected && !f.absent && (
        <div className="slip-line slip-line--total">
          <span>
            नई कुल बचत <b className="amt"><Rupees n={preview.projected.savings} /></b>
            <span className="en" lang="en">New total savings</span>
          </span>
          <span className="text-right">
            बाकी लोन <b className="amt loan"><Rupees n={preview.projected.loanLeft} /></b>
            <span className="en" lang="en">Loan left</span>
          </span>
        </div>
      )}

      {preview.warningTexts.length > 0 && (
        <ul className="slip-warnings" aria-label="Warnings">
          {preview.warningTexts.map((w, i) => (
            <li key={i} className="slip-warning">
              <WarnIcon />
              <span>
                {w.hi}
                <span className="en" lang="en">{w.en}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      {preview.readback && (
        <p className="slip-readback mt-4">
          <SpeakerIcon />
          <span lang={preview.readback.lang}>{preview.readback.text}</span>
        </p>
      )}
    </section>
  );
}
