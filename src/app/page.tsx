import Link from "next/link";
import { Bi, Rupees } from "@/components/Bi";
import { ResetDemoButton, StartMeetingButton } from "@/components/HomeActions";
import { Shell } from "@/components/Shell";
import { VoiceEngineChip } from "@/components/VoiceEngineChip";
import { getDb } from "@/lib/db";
import { homeOverview } from "@/lib/service";

export const dynamic = "force-dynamic";

function dateLabel(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export default function Home() {
  const h = homeOverview(getDb());
  return (
    <Shell>
      <section className="card mb-4 overflow-hidden">
        <div className="bg-green-deep px-5 py-4 text-white">
          <p className="text-xs uppercase tracking-widest text-turmeric-soft">स्वयं सहायता समूह · Self-help group</p>
          <h2 className="mt-1 text-2xl font-bold leading-tight">{h.group.name}</h2>
        </div>
        <dl className="grid grid-cols-3 divide-x divide-line text-center">
          <div className="px-2 py-3">
            <dt>
              <Bi hi="सदस्य" en="Members" />
            </dt>
            <dd className="mt-1 text-xl font-bold tabular-nums">{h.members.length}</dd>
          </div>
          <div className="px-2 py-3">
            <dt>
              <Bi hi="कुल बचत" en="Total savings" />
            </dt>
            <dd className="mt-1 text-xl font-bold text-green-deep">
              <Rupees n={h.totalSavings} />
            </dd>
          </div>
          <div className="px-2 py-3">
            <dt>
              <Bi hi="बाकी लोन" en="Loans outstanding" />
            </dt>
            <dd className="mt-1 text-xl font-bold text-warn">
              <Rupees n={h.loansOutstanding} />
            </dd>
          </div>
        </dl>
        <p className="border-t border-line px-4 py-2 text-center text-sm text-muted">
          हर हफ्ते की बचत <Rupees n={h.group.weeklySaving} className="font-bold text-ink" />
          <span className="en">Weekly saving per member</span>
        </p>
      </section>

      <div className="mb-3">
        <StartMeetingButton resume={h.openMeeting?.id} />
        {h.openMeeting && (
          <p className="mt-2 text-center text-sm text-muted">
            एक मीटिंग खुली है ({dateLabel(h.openMeeting.date)})
            <span className="en">A meeting is open. Resume it, or finish it from the summary.</span>
          </p>
        )}
      </div>

      <section className="mb-5 mt-6">
        <h2 className="mb-2 text-lg font-bold text-green-dark">
          <Bi hi="पिछली मीटिंगें" en="Past meetings" />
        </h2>
        {h.pastMeetings.length === 0 ? (
          <p className="card p-4 text-center text-muted">
            अभी कोई मीटिंग पूरी नहीं हुई
            <span className="en">No closed meetings yet</span>
          </p>
        ) : (
          <ul className="space-y-2">
            {h.pastMeetings.map((m) => (
              <li key={m.id} className="card flex items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <div className="font-bold">{dateLabel(m.date)}</div>
                  <div className="text-sm text-muted">
                    <Rupees n={m.expected} /> जमा · {m.totals.present} उपस्थित, {m.totals.absent} अनुपस्थित
                    <span className="en">Collected · present / absent</span>
                  </div>
                </div>
                <Link href={`/meetings/${m.id}/register`} className="btn btn-ghost !min-h-12 !px-3 text-sm">
                  <Bi hi="रजिस्टर" en="Register" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-lg font-bold text-green-dark">
          <Bi hi="सदस्य और पासबुक" en="Members and passbooks" />
        </h2>
        <ul className="card divide-y divide-line">
          {h.members.map((m) => (
            <li key={m.id}>
              <Link href={`/members/${m.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-green-soft text-sm font-bold text-green-dark">
                  {m.rollNo}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{m.nameHi}</span>
                  <span className="en">{m.nameEn}</span>
                </span>
                <Rupees n={m.savings} className="text-sm text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <VoiceEngineChip />
      <ResetDemoButton />
    </Shell>
  );
}
