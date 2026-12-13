import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Bi, Rupees } from "@/components/Bi";
import { SpeakerIcon } from "@/components/Icons";
import { ListenButton } from "@/components/ListenButton";
import { CheckReceipt } from "@/components/receipt/CheckReceipt";
import { ReceiptNo } from "@/components/receipt/ReceiptNo";
import { Shell } from "@/components/Shell";
import { ShareButton } from "@/components/ShareButton";
import { SmsSlipButton } from "@/components/SmsSlipButton";
import { dbForMember } from "@/lib/scope";
import { formatIndian, passbookSpeech, SPEECH_LANG } from "@/lib/readback";
import { uiLang } from "@/lib/ui-lang-server";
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
  const en = (await uiLang()) === "en";
  const englishSpeech = (grouped: boolean) => {
    const fmt = grouped ? formatIndian : String;
    const loan = m.loanLeft > 0 ? `your loan left is ${fmt(m.loanLeft)} rupees` : "you have no loan left";
    return `${m.nameEn}, your total savings are ${fmt(m.savings)} rupees and ${loan}.`;
  };
  const speech = en ? englishSpeech(false) : passbookSpeech(m);
  const speechLang = en ? "en-IN" : SPEECH_LANG[m.lang];
  return (
    <Shell wide title={{ hi: "पासबुक", en: "Passbook" }} back="/">
      <div className="page-cols">
        <div className="page-main">
          {/* her line in the book, as on the meeting screen */}
          <section className="mtg-member" aria-label="Member">
            <span className="mtg-roll" aria-label={`क्र. ${m.rollNo}`}>
              {m.rollNo}
            </span>
            <div className="min-w-0">
              <h2 className="mtg-name truncate">
                <Bi hi={m.nameHi} en={m.nameEn} />
              </h2>
              <div className="mtg-name-en hi">{m.nameEn}</div>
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
              <Bi
                hi={<>आम किस्त <Rupees n={m.usualInstalment} className="font-bold text-ink" /></>}
                en={<>Usual instalment<span className="en-only"> <Rupees n={m.usualInstalment} className="font-bold text-ink" /></span></>}
              />
            </p>
          </section>

          <div className="page-action">
            <ListenButton text={speech} lang={speechLang} nameHi={m.nameHi.trim().split(/\s+/)[0]} nameEn={m.nameEn.trim().split(/\s+/)[0]} />
            <ShareButton memberId={m.id} name={{ hi: m.nameHi, en: m.nameEn }} />
            <SmsSlipButton member={m} opts={{ date: p.history[0]?.date }} />
            <p className="slip-readback mt-4">
              <SpeakerIcon />
              <span lang={en ? "en" : m.lang}>{en ? englishSpeech(true) : passbookSpeech(m, true)}</span>
            </p>
          </div>
          <CheckReceipt memberId={m.id} meetings={p.history.map((h) => ({ id: h.meetingId, date: h.date }))} />
        </div>

        <section className="ledger page-side" aria-label="History">
          <h2>
            <Bi hi="पिछला हिसाब" en="History" />
          </h2>
          {p.history.length === 0 ? (
            <p className="ledger-empty">
              <Bi hi="अभी कोई बंद मीटिंग नहीं" en="No closed meetings yet" />
            </p>
          ) : (
            <ul>
              {p.history.map((h) => (
                <li key={h.meetingId} className="ledger-row ledger-row--stack">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="ledger-date">{dateLabel(h.date)}</span>
                    {h.absent ? <span className="text-sm font-semibold text-muted"><Bi hi="अनुपस्थित" en="Absent" /></span> : null}
                  </div>
                  {!h.absent && (
                    <ul className="ledger-items">
                      <li>
                        <Bi hi="बचत" en="Savings" /> <b><Rupees n={h.savings} /></b>
                      </li>
                      {h.instalment > 0 && (
                        <li>
                          <Bi hi="किस्त" en="Instalment" /> <b><Rupees n={h.instalment} /></b>
                        </li>
                      )}
                      {h.interest > 0 && (
                        <li>
                          <Bi hi="ब्याज" en="Interest" /> <b><Rupees n={h.interest} /></b>
                        </li>
                      )}
                      {h.fine > 0 && (
                        <li>
                          <Bi hi="जुर्माना" en="Fine" /> <b><Rupees n={h.fine} /></b>
                        </li>
                      )}
                      {h.loanRequest > 0 && (
                        <li>
                          <Bi hi="लोन माँग" en="Loan request" /> <b><Rupees n={h.loanRequest} /></b>
                        </li>
                      )}
                    </ul>
                  )}
                  {h.receipt ? <ReceiptNo code={h.receipt} /> : null}
                  {h.savingsAfter !== null && (
                    <p className="text-sm text-muted">
                      <Bi
                        hi={<>उसके बाद: कुल बचत <Rupees n={h.savingsAfter} />, बाकी लोन <Rupees n={h.loanAfter ?? 0} /></>}
                        en={<>Balance after that meeting<span className="en-only">: total savings <Rupees n={h.savingsAfter} />, loan left <Rupees n={h.loanAfter ?? 0} /></span></>}
                      />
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
