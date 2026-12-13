import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bi } from "@/components/Bi";
import { PrintButton } from "@/components/PrintButton";
import { StepDone } from "@/components/lokos/StepDone";
import { lokosSheet } from "@/lib/lokos";
import { formatIndian } from "@/lib/readback";
import { dbForMeeting } from "@/lib/scope";
import { ServiceError } from "@/lib/service";

const STATUS_HI: Record<string, string> = { requested: "माँगा", approved: "मंज़ूर", rejected: "नामंज़ूर", disbursed: "दिया गया", closed: "पूरा" };

/** Hindi for the English notes lokosSheet() writes (the CSV keeps the English). */
function noteHi(n: string): string {
  if (n === "Present") return "हाज़िर";
  if (n === "Absent") return "गैरहाज़िर";
  if (n === "Not recorded") return "दर्ज नहीं";
  if (n === "fine") return "जुर्माना";
  let m = n.match(/^principal (\d+), interest (\d+)$/);
  if (m) return `मूल ${m[1]}, ब्याज ${m[2]}`;
  m = n.match(/^principal (\d+)$/);
  if (m) return `मूल ${m[1]}`;
  m = n.match(/^loan outstanding (\d+)$/);
  if (m) return `बाकी लोन ${m[1]}`;
  m = n.match(/^(\w+), (\d+) weeks at ([\d.]+)%\/month$/);
  if (m) return `${STATUS_HI[m[1]] ?? m[1]}, ${m[2]} हफ़्ते, ${m[3]}% महीना`;
  return n;
}

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "LokOS शीट / LokOS sheet" };

/**
 * The meeting in LokOS screen order, for the VO e-bookkeeper who re-keys each SHG into LokOS. One card per LokOS
 * screen with exactly what to type, a tick to mark it entered, and the cash in hand to check before "close and upload".
 */
export default async function LokosPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const mid = Number(id);
  if (!Number.isInteger(mid) || mid <= 0) notFound();
  let s;
  try {
    s = lokosSheet(await dbForMeeting(mid), mid);
  } catch (e) {
    if (e instanceof ServiceError) notFound();
    throw e;
  }
  const [y, m, d] = s.meeting.date.split("-");
  return (
    <div className="page page--sheet">
      <div className="no-print mtg-bar page-bar">
        <Link href={`/meeting/${mid}/summary`} className="mtg-back" aria-label="वापस / Back">
          ←
        </Link>
        <h1 className="min-w-0 !text-xl text-green-dark">
          <Bi hi="LokOS में भरने की शीट" en="LokOS entry sheet" />
        </h1>
        <PrintButton />
      </div>

      {s.meeting.status === "open" && (
        <p className="no-print mtg-notice">
          <Bi hi="मीटिंग अभी खुली है। बंद करने के बाद ही LokOS में भरें।" en="The meeting is still open. Enter it in LokOS only after it is closed." />
        </p>
      )}

      <article className="print-sheet sheet">
        <header className="sheet-head">
          <div>
            <h2 className="book-title">{s.group.name}</h2>
            <Bi hi={`मीटिंग नं. ${s.meeting.number}`} en={`Meeting no. ${s.meeting.number}`} className="book-sub" />
          </div>
          <p className="sheet-date">
            <Bi hi={<>दिनांक <b>{`${d}/${m}/${y}`}</b></>} en={<>Date <b>{`${d}/${m}/${y}`}</b></>} />
          </p>
        </header>
        <p className="text-sm">
          <Bi
            hi="LokOS ऐप में SHG लेन-देन की इन्हीं स्क्रीनों में, इसी क्रम में भरें। हर संख्या मीटिंग में बोलकर और सदस्य के 'हाँ' से पक्की हुई है।"
            en="Enter these in the LokOS 'SHG Transaction' screens, in this order. Every number was spoken in the meeting and confirmed by the member's 'yes'."
          />
        </p>

        <ol className="lokos-steps">
          {s.steps.map((st, i) => (
            <li key={st.screen} className="lokos-step">
              <div className="lokos-step-head">
                <h3>
                  <span className="lokos-n">{i + 1}</span> <Bi hi={st.hi} en={st.screen} />
                </h3>
                <StepDone meetingId={mid} step={i + 1} />
              </div>
              {st.notTracked ? (
                <p className="text-sm">
                  <Bi hi="HisaabSuno यह नहीं रखता: कागज़ की किताब के अनुसार भरें (आमतौर पर 0)।" en="HisaabSuno does not record this: enter as per the paper book (usually 0)." />
                </p>
              ) : st.lines.length === 0 ? (
                <p className="text-sm">
                  <Bi hi="इस मीटिंग में कुछ नहीं: 0 भरें।" en="Nothing in this meeting: enter 0." />
                </p>
              ) : (
                <table className="register lokos-table !min-w-0">
                  <tbody>
                    {st.lines.map((l) => (
                      <tr key={`${st.screen}-${l.memberNo}-${l.note ?? ""}`}>
                        <td className="c-no">{l.memberNo}</td>
                        <td className="c-name">
                          <Bi hi={l.nameHi} en={l.nameEn} />
                        </td>
                        <td className="num">{st.screen === "Attendance" ? <Bi hi={noteHi(l.note ?? "")} en={l.note ?? ""} /> : formatIndian(l.amount)}</td>
                        <td className="text-sm">{st.screen === "Attendance" || !l.note ? "" : <Bi hi={noteHi(l.note)} en={l.note} />}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td />
                      <td className="c-name">
                        <Bi hi={st.screen === "Attendance" ? "हाज़िर" : "कुल"} en={st.screen === "Attendance" ? "Present" : "Total"} />
                      </td>
                      <td className="num">{st.screen === "Attendance" ? st.total : formatIndian(st.total)}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              )}
            </li>
          ))}
          <li className="lokos-step">
            <div className="lokos-step-head">
              <h3>
                <span className="lokos-n">{s.steps.length + 1}</span> <Bi hi="मीटिंग बंद करके अपलोड" en="Close and upload meeting" />
              </h3>
              <StepDone meetingId={mid} step={s.steps.length + 1} />
            </div>
            <p>
              <Bi
                hi={<>हाथ में नकद होना चाहिए <b>₹{formatIndian(s.cash.expected)}</b>{s.cash.counted !== null && <>, गिना गया <b>₹{formatIndian(s.cash.counted)}</b></>}। LokOS में हाथ का नकद इससे मिलाएँ।</>}
                en={<>Cash in hand should be <b>₹{formatIndian(s.cash.expected)}</b>{s.cash.counted !== null && <>, counted <b>₹{formatIndian(s.cash.counted)}</b></>}. Match LokOS cash-in-hand to this before uploading.</>}
              />
            </p>
            {s.meeting.hash && (
              <p className="text-xs">
                <Bi hi={<>मीटिंग की मुहर: <code>{s.meeting.hash.slice(0, 12)}</code> {s.sealOk ? "(किताब सही)" : "(किताब में बदलाव मिला)"}</>} en={<>Meeting seal: <code>{s.meeting.hash.slice(0, 12)}</code> {s.sealOk ? "(book verified)" : "(book changed after sealing)"}</>} />
              </p>
            )}
          </li>
        </ol>
        <p className="no-print">
          <a className="btn btn-ghost" href={`/api/meetings/${mid}/export?format=lokos`}>
            <Bi hi="CSV डाउनलोड करें" en="Download as CSV" />
          </a>
        </p>
      </article>
    </div>
  );
}
