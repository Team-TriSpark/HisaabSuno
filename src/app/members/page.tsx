import type { Metadata } from "next";
import Link from "next/link";
import { Bi, Rupees } from "@/components/Bi";
import { LangChip } from "@/components/LangChip";
import { Shell } from "@/components/Shell";
import { scoped } from "@/lib/scope";
import { homeOverview } from "@/lib/service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "पासबुक / Passbooks" };

/** Pick a member to open (and hear) her passbook. One big row per member. */
export default async function MembersPage() {
  const { db, groupId } = await scoped();
  const h = homeOverview(db, groupId);
  return (
    <Shell wide title={{ hi: "किसकी पासबुक?", en: "Whose passbook?" }} back="/">
      <section className="roll roll--grid !border-t-0 !pt-0" aria-label="Members and passbooks">
        {h.members.length === 0 ? (
          <p className="ledger-empty">
            <Bi hi="अभी कोई सदस्य नहीं। समूह में जोड़िए।" en="No members yet. Add them from Group." />
          </p>
        ) : (
          <ol>
            {h.members.map((stored) => {
              // while a meeting is open, show the balance after today's entry (posted for good at close)
              const after = h.afterToday?.members[stored.id];
              const m = after ? { ...stored, ...after } : stored;
              const added = m.savings - stored.savings;
              return (
              <li key={m.id}>
                <Link href={`/members/${m.id}`} className="roll-row roll-row--big">
                  <span className="no">{m.rollNo}</span>
                  <span className="min-w-0">
                    <span className="who block truncate">
                      <Bi hi={m.nameHi} en={m.nameEn} />
                    </span>
                    <LangChip lang={m.lang} />
                  </span>
                  <span className="text-right">
                    <Rupees n={m.savings} className="st block !text-green-dark" />
                    {added > 0 && (
                      <span className="block text-xs text-green-dark">
                        <Bi hi={<>आज +<Rupees n={added} /></>} en={<>Today +<span className="en-only"><Rupees n={added} /></span></>} />
                      </span>
                    )}
                    {m.loanLeft > 0 && (
                      <span className="block text-xs text-warn">
                        <Bi hi={<>लोन <Rupees n={m.loanLeft} /></>} en={<>Loan <span className="en-only"><Rupees n={m.loanLeft} /></span></>} />
                      </span>
                    )}
                  </span>
                </Link>
              </li>
              );
            })}
          </ol>
        )}
      </section>
      <p className="mt-4 text-sm"><Link href="/phone" className="underline"><Bi hi="फोन पर बैलेंस सुनें (डेमो)" en="Hear balance by phone (demo)" /></Link></p>
    </Shell>
  );
}
