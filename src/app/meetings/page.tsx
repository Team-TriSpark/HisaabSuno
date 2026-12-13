import type { Metadata } from "next";
import Link from "next/link";
import { Bi, Rupees } from "@/components/Bi";
import { DownloadIcon, RegisterIcon } from "@/components/Icons";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/client/api";
import { scoped } from "@/lib/scope";
import { homeOverview } from "@/lib/service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "रजिस्टर / Registers" };

const dateLabel = (iso: string) => iso.split("-").reverse().join("/");

/** Every meeting, newest first: its register (printable), minutes, and the file for the CRP. */
export default async function MeetingsPage() {
  const { db, groupId } = await scoped();
  const h = homeOverview(db, groupId);
  const all = [...(h.openMeeting ? [h.openMeeting] : []), ...h.pastMeetings];
  return (
    <Shell wide title={{ hi: "मीटिंग रजिस्टर", en: "Meeting registers" }} back="/">
      <section className="ledger ledger--meetings" aria-label="Meetings">
        {all.length === 0 ? (
          <p className="ledger-empty">
            <Bi hi="अभी कोई मीटिंग नहीं हुई। होम से मीटिंग शुरू करें।" en="No meetings yet. Start one from the home page." />
          </p>
        ) : (
          <ul>
            {all.map((m) => (
              <li key={m.id} className="ledger-row ledger-row--stack">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="ledger-date">{dateLabel(m.date)}</span>
                  {m.status === "open" ? (
                    <span className="text-sm font-semibold text-warn">
                      <Bi hi="खुली है" en="Open" />
                    </span>
                  ) : null}
                </div>
                <p className="text-sm">
                  <Bi
                    hi={<><Rupees n={m.expected} /> जमा, {m.totals.present} उपस्थित, {m.totals.absent} अनुपस्थित</>}
                    en={<><span className="en-only"><Rupees n={m.expected} /></span> collected, {m.totals.present} present, {m.totals.absent} absent</>}
                  />
                </p>
                <div className="row-actions">
                  <Link href={`/meetings/${m.id}/register`} className="btn btn-ghost">
                    <RegisterIcon size={22} /> <Bi hi="रजिस्टर" en="Register" />
                  </Link>
                  {m.status === "closed" && (
                    <Link href={`/meetings/${m.id}/minutes`} className="btn btn-ghost">
                      <Bi hi="कार्यवाही" en="Minutes" />
                    </Link>
                  )}
                  {m.status === "open" && (
                    <Link href={`/meeting/${m.id}`} className="btn btn-primary on-dark">
                      <Bi hi="जारी रखें" en="Resume" />
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {all.length > 0 && (
          <a href={api.exportUrl.group()} className="mtg-textlink mt-4 !items-start" download>
            <span className="inline-flex items-center gap-2">
              <DownloadIcon size={18} /> <Bi hi="पूरे समूह की फ़ाइल (CSV)" en="Whole group file (CSV, for LokOS upload)" />
            </span>
          </a>
        )}
      </section>
    </Shell>
  );
}
