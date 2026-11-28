import { notFound } from "next/navigation";
import { Bi, Rupees } from "@/components/Bi";
import { ListenButton } from "@/components/ListenButton";
import { Shell } from "@/components/Shell";
import { getDb } from "@/lib/db";
import { passbookSpeech, SPEECH_LANG } from "@/lib/readback";
import { passbook, ServiceError } from "@/lib/service";

export const dynamic = "force-dynamic";

const dateLabel = (iso: string) => iso.split("-").reverse().join("/");

export default async function PassbookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) notFound();
  let p;
  try {
    p = passbook(getDb(), n);
  } catch (e) {
    if (e instanceof ServiceError) notFound();
    throw e;
  }
  const m = p.member;
  const speech = passbookSpeech(m);
  return (
    <Shell title={{ hi: "पासबुक", en: "Passbook" }} back="/">
      <section className="card mb-4 overflow-hidden">
        <div className="bg-green-deep px-5 py-4 text-white">
          <p className="text-xs uppercase tracking-widest text-turmeric-soft">क्र. {m.rollNo}</p>
          <h2 className="text-2xl font-bold">{m.nameHi}</h2>
          <p className="text-sm text-white/80">{m.nameEn}</p>
        </div>
        <dl className="grid grid-cols-2 divide-x divide-line text-center">
          <div className="px-2 py-4">
            <dt>
              <Bi hi="कुल बचत" en="Total savings" />
            </dt>
            <dd className="mt-1 text-2xl font-bold text-green-deep">
              <Rupees n={m.savings} />
            </dd>
          </div>
          <div className="px-2 py-4">
            <dt>
              <Bi hi="बाकी लोन" en="Loan left" />
            </dt>
            <dd className="mt-1 text-2xl font-bold text-warn">
              <Rupees n={m.loanLeft} />
            </dd>
          </div>
        </dl>
        <p className="border-t border-line px-4 py-2 text-center text-sm text-muted">
          आम किस्त <Rupees n={m.usualInstalment} className="font-bold text-ink" />
          <span className="en">Usual instalment</span>
        </p>
      </section>

      <div className="mb-5">
        <ListenButton text={speech} lang={SPEECH_LANG[m.lang]} />
        <p className="mt-2 rounded-xl bg-cream-2 p-3 text-sm">🔊 {passbookSpeech(m, true)}</p>
      </div>

      <h2 className="mb-2 text-lg font-bold text-green-dark">
        <Bi hi="पिछला हिसाब" en="History" />
      </h2>
      {p.history.length === 0 ? (
        <p className="card p-4 text-center text-muted">
          अभी कोई बंद मीटिंग नहीं<span className="en">No closed meetings yet</span>
        </p>
      ) : (
        <ul className="space-y-2">
          {p.history.map((h) => (
            <li key={h.meetingId} className="card p-3">
              <div className="mb-1 flex items-center justify-between">
                <b>{dateLabel(h.date)}</b>
                {h.absent ? <span className="rounded-full bg-cream-2 px-2 py-1 text-xs font-bold text-muted">अनुपस्थित</span> : null}
              </div>
              {!h.absent && (
                <p className="text-sm">
                  बचत <b><Rupees n={h.savings} /></b>
                  {h.instalment > 0 && <> · किस्त <b><Rupees n={h.instalment} /></b></>}
                  {h.interest > 0 && <> · ब्याज <b><Rupees n={h.interest} /></b></>}
                  {h.fine > 0 && <> · जुर्माना <b><Rupees n={h.fine} /></b></>}
                  {h.loanRequest > 0 && <> · लोन माँग <b><Rupees n={h.loanRequest} /></b></>}
                </p>
              )}
              {h.savingsAfter !== null && (
                <p className="mt-1 text-xs text-muted">
                  उसके बाद: कुल बचत <Rupees n={h.savingsAfter} /> · बाकी लोन <Rupees n={h.loanAfter ?? 0} />
                  <span className="en">Balance after that meeting</span>
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </Shell>
  );
}
