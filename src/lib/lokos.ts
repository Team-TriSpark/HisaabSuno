/**
 * LokOS handoff sheet: one meeting laid out in the order of the LokOS "SHG Transaction" meeting screens, so the VO
 * e-bookkeeper who re-keys up to 20 SHGs into LokOS can type it straight in, screen by screen.
 *
 * LokOS has no public import or API (docs/DECISIONS.md), so this is a sheet for a person, not a file for a machine.
 * Screen order from the LokOS SHG Transaction manual v2.3.5 (https://cdn.lokos.in/lokos-in/documents/SHGTransactionV2.3.5.pdf):
 * generate meeting -> attendance -> compulsory savings -> voluntary savings -> loan repayment -> other receipts ->
 * loan request -> disbursement -> member summary -> close and upload. Every number comes from the stored book; nothing
 * here computes money beyond sums of stored entries.
 */
import type { DB } from './db';
import { disbursedByMember, loansRequestedIn } from './loans';
import { register } from './service';

export interface LokosLine {
  memberNo: number;
  nameEn: string;
  nameHi: string;
  amount: number;
}

export interface LokosStep {
  /** LokOS screen name, as in the manual */
  screen: string;
  hi: string;
  /** one line per member with a non-zero amount (attendance: every member) */
  lines: Array<LokosLine & { note?: string }>;
  total: number;
  /** shown instead of lines when HisaabSuno does not record this screen */
  notTracked?: boolean;
}

export function lokosSheet(db: DB, meetingId: number) {
  const r = register(db, meetingId);
  const number = (
    db.prepare('SELECT COUNT(*) AS n FROM meetings WHERE group_id = ? AND id <= ?').get(r.meeting.groupId, meetingId) as { n: number }
  ).n;
  const base = (x: (typeof r.rows)[number]) => ({ memberNo: x.sNo, nameEn: x.member.nameEn, nameHi: x.member.nameHi });
  const money = (pick: (x: (typeof r.rows)[number]) => number) =>
    r.rows.filter((x) => x.status === 'present' && pick(x) > 0).map((x) => ({ ...base(x), amount: pick(x) }));
  const sum = (ls: LokosLine[]) => ls.reduce((s, l) => s + l.amount, 0);

  const attendance = r.rows.map((x) => ({ ...base(x), amount: 0, note: x.status === 'present' ? 'Present' : x.status === 'absent' ? 'Absent' : 'Not recorded' }));
  const savings = money((x) => x.savings);
  const principal = money((x) => x.instalment);
  const interest = money((x) => x.interest);
  const repayment = principal.map((l) => {
    const i = interest.find((k) => k.memberNo === l.memberNo)?.amount ?? 0;
    return { ...l, note: i ? `principal ${l.amount}, interest ${i}` : `principal ${l.amount}` };
  });
  for (const k of interest) if (!principal.some((l) => l.memberNo === k.memberNo)) repayment.push({ ...k, amount: 0, note: `principal 0, interest ${k.amount}` });
  const fines = money((x) => x.fine).map((l) => ({ ...l, note: 'fine' }));
  const requested = loansRequestedIn(db, meetingId);
  const byNo = new Map(r.rows.map((x) => [x.member.id, x]));
  const requests = requested.map((l) => ({ ...base(byNo.get(l.memberId)!), amount: l.amount, note: `${l.status}, ${l.weeks} weeks at ${l.ratePctMonth}%/month` }));
  const paidOut = [...disbursedByMember(db, meetingId)].map(([memberId, amount]) => ({ ...base(byNo.get(memberId)!), amount }));
  const summaryLines = r.rows.map((x) => ({ ...base(x), amount: x.totalSavings, note: `loan outstanding ${x.loanLeft}` }));

  const steps: LokosStep[] = [
    { screen: 'Attendance', hi: 'हाज़िरी', lines: attendance, total: attendance.filter((a) => a.note === 'Present').length },
    { screen: 'Compulsory savings', hi: 'अनिवार्य बचत', lines: savings, total: sum(savings) },
    { screen: 'Voluntary savings', hi: 'स्वैच्छिक बचत', lines: [], total: 0, notTracked: true },
    { screen: 'Loan repayment', hi: 'लोन वापसी (मूल + ब्याज)', lines: repayment, total: sum(principal) + sum(interest) },
    { screen: 'Other receipts', hi: 'अन्य प्राप्ति (जुर्माना)', lines: fines, total: sum(fines) },
    { screen: 'Loan request', hi: 'लोन की माँग', lines: requests, total: sum(requests) },
    { screen: 'Disbursement', hi: 'लोन वितरण', lines: paidOut, total: sum(paidOut) },
    { screen: 'Member summary', hi: 'सदस्य सारांश (कुल बचत)', lines: summaryLines, total: r.totals.totalSavings },
  ];
  return {
    group: r.group,
    meeting: { id: r.meeting.id, number, date: r.meeting.date, status: r.meeting.status, hash: r.meeting.hash },
    steps,
    cash: { expected: r.expected, counted: r.cashCounted },
    loanOutstanding: r.totals.loanLeft,
    sealOk: r.seal.ok,
  };
}

export type LokosSheet = ReturnType<typeof lokosSheet>;

/** The same sheet as rows for a CSV: step, screen, member no, member, amount, note. */
export function lokosRows(s: LokosSheet): Array<Array<string | number>> {
  const out: Array<Array<string | number>> = [];
  s.steps.forEach((st, i) => {
    if (st.notTracked) out.push([i + 1, st.screen, '', '', '', 'not recorded by HisaabSuno: enter 0 or as per the paper book']);
    for (const l of st.lines) out.push([i + 1, st.screen, l.memberNo, l.nameEn, st.screen === 'Attendance' ? '' : l.amount, l.note ?? '']);
    out.push([i + 1, st.screen, '', 'TOTAL', st.total, '']);
  });
  out.push([s.steps.length + 1, 'Close and upload meeting', '', 'Cash in hand (expected)', s.cash.expected, s.cash.counted === null ? 'not counted' : `counted ${s.cash.counted}`]);
  return out;
}

export const LOKOS_HEADER = ['Step', 'LokOS screen', 'Member no', 'Member name', 'Amount (Rs)', 'Note'];
