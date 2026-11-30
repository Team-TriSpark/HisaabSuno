import Link from "next/link";
import { Bi, Rupees } from "@/components/Bi";
import { ResetDemoButton, StartMeetingButton } from "@/components/HomeActions";
import { Shell } from "@/components/Shell";
import { VoiceEngineChip } from "@/components/VoiceEngineChip";
import { scoped } from "@/lib/scope";
import { homeOverview } from "@/lib/service";

export const dynamic = "force-dynamic";

function dateLabel(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export default async function Home() {
  const { db, groupId } = await scoped();
  const h = homeOverview(db, groupId);
  return (
    <Shell wide>
      <div className="page-cols">
        <div className="page-main">
          {/* the group's page in the book */}
          <section className="book-head" aria-label="Group">
            <h1 className="book-title">{h.group.name}</h1>
            <Bi hi="स्वयं सहायता समूह" en="Self-help group" className="book-sub" />
            <Bi
              className="book-note demo-note"
              hi="डेमो समूह: 8 नमूना सदस्य, नमूना बचत और लोन। यह कॉपी सिर्फ़ आपकी है, कभी भी रीसेट करें।"
              en="Demo group: 8 sample members with sample savings and loans. This copy is yours alone; reset it any time."
            />
            <dl className="mtg-balances figures">
              <div>
                <dt>
                  <Bi hi="सदस्य" en="Members" />
                </dt>
                <dd className="tabular-nums">{h.members.length}</dd>
              </div>
              <div>
                <dt>
                  <Bi hi="कुल बचत" en="Total savings" />
                </dt>
                <dd className="text-green-deep">
                  <Rupees n={h.totalSavings} />
                </dd>
              </div>
              <div>
                <dt>
                  <Bi hi="बाकी लोन" en="Loans outstanding" />
                </dt>
                <dd className="text-warn">
                  <Rupees n={h.loansOutstanding} />
                </dd>
              </div>
            </dl>
            <p className="book-note">
              <Bi
                hi={<>हर हफ्ते की बचत <Rupees n={h.group.weeklySaving} className="font-bold text-ink" /></>}
                en={<>Weekly saving per member<span className="en-only">: <Rupees n={h.group.weeklySaving} className="font-bold text-ink" /></span></>}
              />
            </p>
          </section>

          <div className="page-action">
            <StartMeetingButton resume={h.openMeeting?.id} />
            {h.openMeeting && (
              <p className="book-note">
                <Bi
                  hi={<>एक मीटिंग खुली है ({dateLabel(h.openMeeting.date)})</>}
                  en={<>A meeting is open ({dateLabel(h.openMeeting.date)}). Resume it, or finish it from the summary.</>}
                />
              </p>
            )}
          </div>

          <section className="ledger" aria-label="Past meetings">
            <h2>
              <Bi hi="पिछली मीटिंगें" en="Past meetings" />
            </h2>
            {h.pastMeetings.length === 0 ? (
              <p className="ledger-empty">
                <Bi hi="अभी कोई मीटिंग पूरी नहीं हुई" en="No closed meetings yet" />
              </p>
            ) : (
              <ul>
                {h.pastMeetings.map((m) => (
                  <li key={m.id} className="ledger-row">
                    <div className="min-w-0 flex-1">
                      <div className="ledger-date">{dateLabel(m.date)}</div>
                      <div className="text-sm">
                        <Bi
                          hi={<><Rupees n={m.expected} /> जमा, {m.totals.present} उपस्थित, {m.totals.absent} अनुपस्थित</>}
                          en={<><span className="en-only"><Rupees n={m.expected} /> </span>collected,<span className="en-only"> {m.totals.present}</span> present,<span className="en-only"> {m.totals.absent}</span> absent</>}
                        />
                      </div>
                    </div>
                    <Link href={`/meetings/${m.id}/register`} className="mtg-textlink text-sm">
                      <Bi hi="रजिस्टर" en="Register" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section className="roll page-side" aria-label="Members and passbooks">
          <h2>
            <Bi hi="सदस्य और पासबुक" en="Members and passbooks" />
          </h2>
          <ol>
            {h.members.map((m) => (
              <li key={m.id}>
                <Link href={`/members/${m.id}`} className="roll-row">
                  <span className="no">{m.rollNo}</span>
                  <span className="min-w-0">
                    <span className="who block truncate">
                      <Bi hi={m.nameHi} en={m.nameEn} />
                    </span>
                  </span>
                  <Rupees n={m.savings} className="st" />
                </Link>
              </li>
            ))}
          </ol>
          <div className="page-foot">
            <VoiceEngineChip />
            <ResetDemoButton />
          </div>
        </section>
      </div>
    </Shell>
  );
}
