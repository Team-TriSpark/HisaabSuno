import { Bi, Rupees } from "@/components/Bi";
import { SpeakerIcon, WarnIcon } from "@/components/Icons";
import { WhyAsked } from "@/components/meeting/WhyAsked";
import type { PreviewResult } from "@/lib/service";
import { whyWarnings } from "@/lib/why-asked";

const FIELD_LABELS = [
  { key: "savings", hi: "बचत", en: "Savings" },
  { key: "instalment", hi: "किस्त", en: "Instalment" },
  { key: "interest", hi: "ब्याज", en: "Interest" },
  { key: "fine", hi: "जुर्माना", en: "Fine" },
  { key: "loanRequest", hi: "लोन माँग", en: "Loan request" },
] as const;

/** The parsed entry: fields, projected balances, warnings, and the exact sentence that is read back. */
export function EntryCard({ preview, readbackSlot }: { preview: PreviewResult; readbackSlot?: React.ReactNode }) {
  const f = preview.fields;
  if (!f) return null;
  const parts = FIELD_LABELS.filter((l) => f[l.key] > 0);
  return (
    <section className="slip" aria-label="Entry card">
      {f.absent ? (
        <p className="slip-empty">
          <Bi hi="आज अनुपस्थित" en="Absent today" />
        </p>
      ) : parts.length === 0 ? (
        <p className="slip-empty">
          <Bi hi="कुछ जमा नहीं" en="Nothing deposited" />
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
            <Bi
              hi={<>नई कुल बचत <b className="amt"><Rupees n={preview.projected.savings} /></b></>}
              en={<>New total savings<span className="en-only"> <b className="amt"><Rupees n={preview.projected.savings} /></b></span></>}
            />
          </span>
          <span className="text-right">
            <Bi
              hi={<>बाकी लोन <b className="amt loan"><Rupees n={preview.projected.loanLeft} /></b></>}
              en={<>Loan left<span className="en-only"> <b className="amt loan"><Rupees n={preview.projected.loanLeft} /></b></span></>}
            />
          </span>
        </div>
      )}

      {preview.warningTexts.length > 0 && (
        <ul className="slip-warnings" aria-label="Warnings">
          {preview.warningTexts.map((w, i) => (
            <li key={i} className="slip-warning">
              <WarnIcon />
              <span>
                <Bi hi={w.hi} en={w.en} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <WhyAsked lines={whyWarnings(preview.needs ? [] : preview.warnings)} />

      {preview.readback && readbackSlot ? (
        <div className="mt-4">{readbackSlot}</div>
      ) : preview.readback && (
        <p className="slip-readback mt-4">
          <SpeakerIcon />
          <span lang={preview.readback.lang}>{preview.readback.text}</span>
        </p>
      )}
    </section>
  );
}
