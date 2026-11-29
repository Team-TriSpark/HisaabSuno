import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Bi, Rupees } from "@/components/Bi";
import { SpeakerIcon } from "@/components/Icons";
import { ListenButton } from "@/components/ListenButton";
import { Shell } from "@/components/Shell";
import { dbForMember } from "@/lib/scope";
import { passbookSpeech, SPEECH_LANG } from "@/lib/readback";
import { passbook, ServiceError } from "@/lib/service";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  try {
    const m = passbook(await dbForMember(Number(id)), Number(id)).member;
    return { title: `पासबुक: ${m.nameHi} / Passbook` };
  } catch {
    return { title: "पासबुक / Passbook" };
  }
}

const dateLabel = (iso: string) => iso.split("-").reverse().join("/");

export default async function PassbookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) notFound();
  let p;
  try {
    p = passbook(await dbForMember(n), n);
  } catch (e) {
    if (e instanceof ServiceError) notFound();
    throw e;
  }
  const m = p.member;
  const speech = passbookSpeech(m);
  return (
    <Shell title={{ hi: "पासबुक", en: "Passbook" }} back="/">
      <div className="page-cols">
        <div className="page-main">
          {/* her line in the book, as on the meeting screen */}
          <section className="mtg-member" aria-label="Member">
            <span className="mtg-roll" aria-label={`क्र. ${m.rollNo}`}>
              {m.rollNo}
            </span>
            <div className="min-w-0">
              <h2 className="mtg-name truncate">{m.nameHi}</h2>
              <div className="mtg-name-en">{m.nameEn}</div>
            </div>
            <dl className="mtg-balances figures figures--two">
              <div>
                <dt>
                  <Bi hi="कुल बचत" en="Total savings" />
                </dt>
                <dd className="text-green-deep">
                  <Rupees n={m.savings} />
                </dd>
              </div>
              <div>
                <dt>
                  <Bi hi="बाकी लोन" en="Loan left" />
                </dt>
                <dd className="text-warn">
                  <Rupees n={m.loanLeft} />
                </dd>
              </div>
            </dl>
            <p className="book-note col-span-2">
              आम किस्त <Rupees n={m.usualInstalment} className="font-bold text-ink" />
              <span className="en" lang="en">Usual instalment</span>
            </p>
          </section>

          <div className="page-action">
            <ListenButton text={speech} lang={SPEECH_LANG[m.lang]} />
            <p className="slip-readback mt-4">
              <SpeakerIcon />
              <span lang={m.lang}>{passbookSpeech(m, true)}</span>
            </p>
          </div>
        </div>

        <section className="ledger page-side" aria-label="History">
          <h2>
            <Bi hi="पिछला हिसाब" en="History" />
          </h2>
          {p.history.length === 0 ? (
            <p className="ledger-empty">
              अभी कोई बंद मीटिंग नहीं<span className="en" lang="en">No closed meetings yet</span>
            </p>
          ) : (
            <ul>
              {p.history.map((h) => (
                <li key={h.meetingId} className="ledger-row ledger-row--stack">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="ledger-date">{dateLabel(h.date)}</span>
                    {h.absent ? <span className="text-sm font-semibold text-muted">अनुपस्थित</span> : null}
                  </div>
                  {!h.absent && (
                    <ul className="ledger-items">
                      <li>
                        बचत <b><Rupees n={h.savings} /></b>
                      </li>
                      {h.instalment > 0 && (
                        <li>
                          किस्त <b><Rupees n={h.instalment} /></b>
                        </li>
                      )}
                      {h.interest > 0 && (
                        <li>
                          ब्याज <b><Rupees n={h.interest} /></b>
                        </li>
                      )}
                      {h.fine > 0 && (
                        <li>
                          जुर्माना <b><Rupees n={h.fine} /></b>
                        </li>
                      )}
                      {h.loanRequest > 0 && (
                        <li>
                          लोन माँग <b><Rupees n={h.loanRequest} /></b>
                        </li>
                      )}
                    </ul>
                  )}
                  {h.savingsAfter !== null && (
                    <p className="text-sm text-muted">
                      उसके बाद: कुल बचत <Rupees n={h.savingsAfter} />, बाकी लोन <Rupees n={h.loanAfter ?? 0} />
                      <span className="en" lang="en">Balance after that meeting</span>
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Shell>
  );
}
