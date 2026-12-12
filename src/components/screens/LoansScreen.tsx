"use client";

import { useCallback, useEffect, useState } from "react";
import { Bi, Rupees } from "@/components/Bi";
import { LoanVote } from "@/components/loans/LoanVote";
import { failKind, StateNote, type NoteKind } from "@/components/StateNote";
import { api, type Loan, type LoanDetail, type ScheduleRow } from "@/lib/client/api";

const STATUS: Record<Loan["status"], { hi: string; en: string }> = {
  requested: { hi: "माँगा है", en: "Requested" },
  approved: { hi: "मंज़ूर", en: "Approved" },
  disbursed: { hi: "चल रहा है", en: "Running" },
  rejected: { hi: "नामंज़ूर", en: "Rejected" },
  closed: { hi: "चुक गया", en: "Repaid" },
};

const dateLabel = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split("-").reverse().join("/") : iso);

/** The repayment table: week, date, principal, interest, total. Totals at the foot. */
export function ScheduleTable({ rows }: { rows: ScheduleRow[] }) {
  if (!rows.length) return null;
  const tp = rows.reduce((s, r) => s + r.principal, 0);
  const ti = rows.reduce((s, r) => s + r.interest, 0);
  return (
    <div className="sheet-scroll" tabIndex={0} aria-label="Repayment schedule">
      <table className="register schedule">
        <thead>
          <tr>
            <th className="num">
              <Bi hi="हफ्ता" en="Week" />
            </th>
            <th>
              <Bi hi="तारीख" en="Due" />
            </th>
            <th className="num">
              <Bi hi="मूल" en="Principal" />
            </th>
            <th className="num">
              <Bi hi="ब्याज" en="Interest" />
            </th>
            <th className="num">
              <Bi hi="कुल" en="Total" />
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.week}>
              <td className="num">{r.week}</td>
              <td>{dateLabel(r.due)}</td>
              <td className="num">
                <Rupees n={r.principal} />
              </td>
              <td className="num">
                <Rupees n={r.interest} />
              </td>
              <td className="num">
                <Rupees n={r.principal + r.interest} />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2}>
              <Bi hi="कुल" en="Total" />
            </td>
            <td className="num">
              <Rupees n={tp} />
            </td>
            <td className="num">
              <Rupees n={ti} />
            </td>
            <td className="num">
              <Rupees n={tp + ti} />
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function LoanRow({ loan }: { loan: Loan }) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<LoanDetail | null>(null);
  const [fail, setFail] = useState<NoteKind | null>(null);
  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && !detail) {
      const r = await api.loan(loan.id);
      if (r.ok) setDetail(r.data);
      else setFail(failKind(r));
    }
  }
  const running = loan.status === "disbursed" || loan.status === "approved";
  return (
    <li className="loan-row" data-status={loan.status}>
      <button type="button" className="loan-line" aria-expanded={open} onClick={toggle}>
        <span className="min-w-0">
          <span className="who block truncate">{loan.memberName}</span>
          <span className="loan-status">
            <Bi hi={STATUS[loan.status].hi} en={STATUS[loan.status].en} />
          </span>
        </span>
        <span className="text-right">
          <Rupees n={loan.amount} className="loan-amt block" />
          {running && (
            <span className="block text-sm text-warn">
              <Bi hi={<>बाकी <Rupees n={loan.outstanding} /></>} en={<>Left <span className="en-only"><Rupees n={loan.outstanding} /></span></>} />
            </span>
          )}
        </span>
        <span className="loan-chev" aria-hidden>
          {open ? "−" : "+"}
        </span>
      </button>
      {open && (
        <div className="loan-detail">
          {fail ? (
            <StateNote kind={fail} back={false} />
          ) : !detail ? (
            <StateNote kind="loading" />
          ) : detail.schedule.length ? (
            <ScheduleTable rows={detail.schedule} />
          ) : (
            <p className="book-note">
              <Bi hi="इस लोन की किस्तों की सूची नहीं है।" en="No instalment schedule for this loan." />
            </p>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * Loans: first the requests waiting for the group's vote (one at a time, by voice or tap), then the loans
 * running with what is left, each opening to its repayment table.
 */
export function LoansScreen({ openMeetingId }: { openMeetingId: number | null }) {
  const [loans, setLoans] = useState<Loan[] | null>(null);
  const [fail, setFail] = useState<NoteKind | null>(null);
  const [lastSchedule, setLastSchedule] = useState<{ loan: Loan; rows: ScheduleRow[] } | null>(null);

  const load = useCallback(async () => {
    setFail(null);
    const r = await api.loans();
    if (r.ok) setLoans(r.data.loans);
    else setFail(failKind(r));
  }, []);

  useEffect(() => {
    let alive = true;
    void api.loans().then((r) => {
      if (!alive) return;
      if (r.ok) setLoans(r.data.loans);
      else setFail(failKind(r));
    });
    return () => {
      alive = false;
    };
  }, []);

  if (fail) {
    return fail === "soon" ? (
      <StateNote kind="soon" hi="लोन का हिस्सा जल्द आ रहा है। मीटिंग में लोन की माँग अभी भी लिखी जाती है।" en="Loans are coming soon. Loan requests are still recorded in the meeting." />
    ) : (
      <StateNote kind={fail} onRetry={load} />
    );
  }
  if (!loans) return <StateNote kind="loading" />;

  const requests = loans.filter((l) => l.status === "requested");
  const running = loans.filter((l) => l.status === "disbursed" || l.status === "approved");
  const done = loans.filter((l) => l.status === "rejected" || l.status === "closed");
  const outstanding = running.reduce((s, l) => s + l.outstanding, 0);

  return (
    <div className="page-cols">
      <div className="page-main">
        {requests.length > 0 ? (
          <LoanVote
            requests={requests}
            meetingId={openMeetingId ?? requests[0].requestedMeetingId}
            onDecided={(loan, schedule) => {
              setLoans((ls) => (ls ?? []).map((l) => (l.id === loan.id ? loan : l)));
              if (schedule?.length) setLastSchedule({ loan, rows: schedule });
            }}
          />
        ) : (
          <p className="well">
            <span>
              <Bi hi="कोई लोन वोट के लिए बाकी नहीं। माँग मीटिंग में बोलिए: “दो हज़ार लोन चाहिए”।" en="No loan waiting for a vote. Ask in the meeting: “I need a loan of 2000”." />
            </span>
          </p>
        )}
        {lastSchedule && (
          <section aria-label="New schedule">
            <h2 className="!text-lg">
              <Bi hi={`${lastSchedule.loan.memberName} जी की किस्तें`} en={`${lastSchedule.loan.memberName}: repayment schedule`} />
            </h2>
            <ScheduleTable rows={lastSchedule.rows} />
          </section>
        )}
      </div>
      <section className="ledger page-side" aria-label="Loans">
        <h2>
          <Bi hi="चल रहे लोन" en="Running loans" />
        </h2>
        <p className="book-note">
          <Bi hi={<>कुल बाकी <Rupees n={outstanding} className="font-bold text-warn" /></>} en={<>Total outstanding <span className="en-only"><Rupees n={outstanding} className="font-bold text-warn" /></span></>} />
        </p>
        {running.length === 0 ? (
          <p className="ledger-empty">
            <Bi hi="अभी कोई लोन नहीं चल रहा" en="No loans running" />
          </p>
        ) : (
          <ul className="loan-list">
            {running.map((l) => (
              <LoanRow key={l.id} loan={l} />
            ))}
          </ul>
        )}
        {done.length > 0 && (
          <>
            <h2 className="mt-6">
              <Bi hi="पुराने फ़ैसले" en="Past decisions" />
            </h2>
            <ul className="loan-list">
              {done.map((l) => (
                <LoanRow key={l.id} loan={l} />
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
