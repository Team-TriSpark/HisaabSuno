import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bi } from "@/components/Bi";
import { PrintButton } from "@/components/PrintButton";
import { dbForMeeting } from "@/lib/scope";
import { formatIndian } from "@/lib/readback";
import { register, ServiceError } from "@/lib/service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "मीटिंग रजिस्टर / Meeting register" };

const n = (v: number) => (v ? formatIndian(v) : "–");

/** Printable register in the layout of the paper SHG book. Print CSS lives in globals.css. */
export default async function RegisterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const mid = Number(id);
  if (!Number.isInteger(mid) || mid <= 0) notFound();
  let r;
  try {
    r = register(await dbForMeeting(mid), mid);
  } catch (e) {
    if (e instanceof ServiceError) notFound();
    throw e;
  }
  const [y, m, d] = r.meeting.date.split("-");
  return (
    <div className="page page--sheet">
      <div className="no-print mtg-bar page-bar">
        <Link href={r.meeting.status === "open" ? `/meeting/${mid}/summary` : "/"} className="mtg-back" aria-label="वापस / Back">
          ←
        </Link>
        <h1 className="min-w-0 !text-xl text-green-dark">
          <Bi hi="मीटिंग रजिस्टर" en="Meeting register" />
        </h1>
        <PrintButton />
      </div>

      {r.meeting.status === "open" && (
        <p className="no-print mtg-notice">
          <Bi hi="मीटिंग अभी खुली है, आँकड़े अनुमानित हैं" en="Meeting still open: totals are projected" />
        </p>
      )}

      <article className="print-sheet sheet">
        <header className="sheet-head">
          <div>
            <h2 className="book-title">{r.group.name}</h2>
            <Bi hi="साप्ताहिक बैठक रजिस्टर" en="Weekly meeting register" className="book-sub" />
          </div>
          {r.meeting.status === "open" && (
            <p className="provisional print-only">
              <Bi hi="अनुमानित" en="Provisional: the meeting is still open" />
            </p>
          )}
          <p className="sheet-date">
            <Bi hi={<>दिनांक <b>{`${d}/${m}/${y}`}</b></>} en={<>Date <b>{`${d}/${m}/${y}`}</b></>} />
          </p>
        </header>

        <div className="sheet-scroll" tabIndex={0} role="region" aria-label="Register table">
          <table className="register">
            <thead>
              <tr>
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
                  <th key={en} scope="col">
                    <Bi hi={hi} en={en} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.rows.map((row) => (
                <tr key={row.member.id}>
                  <td className="c-no">{row.sNo}</td>
                  <td className="c-name">
                    <Bi hi={row.member.nameHi} en={row.member.nameEn} />
                  </td>
                  {row.status === "absent" ? (
                    <td className="c-absent" colSpan={1}>
                      <Bi hi="अनुपस्थित" en="Absent" />
                    </td>
                  ) : (
                    <td className="num">{row.status === "pending" ? "" : n(row.savings)}</td>
                  )}
                  <td className="num">{formatIndian(row.totalSavings)}</td>
                  <td className="num">{n(row.instalment)}</td>
                  <td className="num">{n(row.interest)}</td>
                  <td className="num">{n(row.fine)}</td>
                  <td className="num">{n(row.loanLeft)}</td>
                  <td className="c-sign" />
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td />
                <td className="c-name">
                  <Bi hi="कुल" en="Total" />
                </td>
                <td className="num">{formatIndian(r.totals.savings)}</td>
                <td className="num">{formatIndian(r.totals.totalSavings)}</td>
                <td className="num">{formatIndian(r.totals.instalment)}</td>
                <td className="num">{formatIndian(r.totals.interest)}</td>
                <td className="num">{formatIndian(r.totals.fine)}</td>
                <td className="num">{formatIndian(r.totals.loanLeft)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="sheet-close">
        <dl className="sheet-figures">
          <div>
            <dt>
              <Bi hi="कैश होना चाहिए" en="Expected cash" />
            </dt>
            <dd>₹{formatIndian(r.expected)}</dd>
          </div>
          <div>
            <dt>
              <Bi hi="गिना हुआ कैश" en="Cash counted" />
            </dt>
            <dd>{r.cashCounted === null ? "–" : `₹${formatIndian(r.cashCounted)}`}</dd>
          </div>
          <div>
            <dt>
              <Bi hi="लोन की माँग" en="Loan requests" />
            </dt>
            <dd>₹{formatIndian(r.totals.loanRequest)}</dd>
          </div>
          <div>
            <dt>
              <Bi hi="उपस्थित / अनुपस्थित" en="Present / absent" />
            </dt>
            <dd>
              {r.totals.present} / {r.totals.absent}
            </dd>
          </div>
        </dl>

        <div className="sheet-sign">
          {[
            ["अध्यक्ष", "President"],
            ["सचिव / लेखाकार", "Secretary / accountant"],
            ["कोषाध्यक्ष", "Treasurer"],
          ].map(([hi, en]) => (
            <div key={en}>
              <Bi hi={hi} en={en} />
            </div>
          ))}
        </div>
        </div>
      </article>
    </div>
  );
}
