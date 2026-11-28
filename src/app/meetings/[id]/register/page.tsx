import Link from "next/link";
import { notFound } from "next/navigation";
import { Bi } from "@/components/Bi";
import { PrintButton } from "@/components/PrintButton";
import { getDb } from "@/lib/db";
import { formatIndian } from "@/lib/readback";
import { register, ServiceError } from "@/lib/service";

export const dynamic = "force-dynamic";

const n = (v: number) => (v ? formatIndian(v) : "–");

/** Printable register in the layout of the paper SHG book. Print CSS lives in globals.css. */
export default async function RegisterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const mid = Number(id);
  if (!Number.isInteger(mid) || mid <= 0) notFound();
  let r;
  try {
    r = register(getDb(), mid);
  } catch (e) {
    if (e instanceof ServiceError) notFound();
    throw e;
  }
  const [y, m, d] = r.meeting.date.split("-");
  return (
    <div className="mx-auto w-full max-w-[900px] px-3 pb-16 pt-3">
      <div className="no-print mb-3 flex items-center gap-2">
        <Link href={r.meeting.status === "open" ? `/meeting/${mid}/summary` : "/"} className="btn btn-ghost !min-h-12 !w-12 !rounded-full !p-0 text-xl" aria-label="वापस / Back">
          ←
        </Link>
        <h1 className="flex-1 text-xl font-bold text-green-dark">
          <Bi hi="मीटिंग रजिस्टर" en="Meeting register" />
        </h1>
        <PrintButton />
      </div>

      {r.meeting.status === "open" && (
        <p className="no-print mb-3 rounded-xl bg-warn-soft p-2 text-center text-sm font-semibold text-warn">
          मीटिंग अभी खुली है, आँकड़े अनुमानित हैं<span className="en !text-warn">Meeting still open: totals are projected</span>
        </p>
      )}

      <article className="print-sheet card p-4">
        <header className="mb-3 flex flex-wrap items-end justify-between gap-2 border-b border-line pb-2">
          <div>
            <h2 className="text-2xl font-bold">{r.group.name}</h2>
            <p className="text-sm text-muted">साप्ताहिक बैठक रजिस्टर · Weekly meeting register</p>
          </div>
          <p className="text-right">
            दिनांक <b>{`${d}/${m}/${y}`}</b>
            <span className="en">Date</span>
          </p>
        </header>

        <div className="overflow-x-auto">
          <table className="register w-full min-w-[760px] border-collapse text-sm">
            <thead>
              <tr className="bg-green-soft text-left">
                {[
                  ["क्र.", "S.No"],
                  ["नाम", "Name"],
                  ["इस हफ्ते की बचत", "Savings this week"],
                  ["कुल बचत", "Total savings"],
                  ["किस्त", "Instalment"],
                  ["ब्याज", "Interest"],
                  ["जुर्माना", "Fine"],
                  ["बाकी लोन", "Loan left"],
                  ["हस्ताक्षर / अंगूठा", "Signature / thumb"],
                ].map(([hi, en]) => (
                  <th key={en} className="border border-line px-2 py-2 align-bottom">
                    {hi}
                    <span className="en">{en}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.rows.map((row) => (
                <tr key={row.member.id} className="h-12">
                  <td className="border border-line px-2 text-center">{row.sNo}</td>
                  <td className="border border-line px-2 font-semibold">
                    {row.member.nameHi}
                    <span className="en">{row.member.nameEn}</span>
                  </td>
                  {row.status === "absent" ? (
                    <td className="border border-line px-2 text-center text-muted" colSpan={1}>
                      अनुपस्थित
                    </td>
                  ) : (
                    <td className="border border-line px-2 text-right tabular-nums">{row.status === "pending" ? "" : n(row.savings)}</td>
                  )}
                  <td className="border border-line px-2 text-right tabular-nums">{formatIndian(row.totalSavings)}</td>
                  <td className="border border-line px-2 text-right tabular-nums">{n(row.instalment)}</td>
                  <td className="border border-line px-2 text-right tabular-nums">{n(row.interest)}</td>
                  <td className="border border-line px-2 text-right tabular-nums">{n(row.fine)}</td>
                  <td className="border border-line px-2 text-right tabular-nums">{n(row.loanLeft)}</td>
                  <td className="w-40 border border-line px-2" />
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-cream-2 font-bold">
                <td className="border border-line px-2" />
                <td className="border border-line px-2">
                  कुल<span className="en">Total</span>
                </td>
                <td className="border border-line px-2 text-right tabular-nums">{formatIndian(r.totals.savings)}</td>
                <td className="border border-line px-2 text-right tabular-nums">{formatIndian(r.totals.totalSavings)}</td>
                <td className="border border-line px-2 text-right tabular-nums">{formatIndian(r.totals.instalment)}</td>
                <td className="border border-line px-2 text-right tabular-nums">{formatIndian(r.totals.interest)}</td>
                <td className="border border-line px-2 text-right tabular-nums">{formatIndian(r.totals.fine)}</td>
                <td className="border border-line px-2 text-right tabular-nums">{formatIndian(r.totals.loanLeft)}</td>
                <td className="border border-line px-2" />
              </tr>
            </tfoot>
          </table>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div>
            <dt>
              कैश होना चाहिए<span className="en">Expected cash</span>
            </dt>
            <dd className="text-lg font-bold tabular-nums">₹{formatIndian(r.expected)}</dd>
          </div>
          <div>
            <dt>
              गिना हुआ कैश<span className="en">Cash counted</span>
            </dt>
            <dd className="text-lg font-bold tabular-nums">{r.cashCounted === null ? "–" : `₹${formatIndian(r.cashCounted)}`}</dd>
          </div>
          <div>
            <dt>
              लोन की माँग<span className="en">Loan requests</span>
            </dt>
            <dd className="text-lg font-bold tabular-nums">₹{formatIndian(r.totals.loanRequest)}</dd>
          </div>
          <div>
            <dt>
              उपस्थित / अनुपस्थित<span className="en">Present / absent</span>
            </dt>
            <dd className="text-lg font-bold tabular-nums">
              {r.totals.present} / {r.totals.absent}
            </dd>
          </div>
        </dl>

        <div className="mt-10 grid grid-cols-3 gap-6 text-center text-sm">
          {["अध्यक्ष", "सचिव / लेखाकार", "कोषाध्यक्ष"].map((t) => (
            <div key={t} className="border-t border-black pt-1">
              {t}
            </div>
          ))}
        </div>
      </article>
    </div>
  );
}
