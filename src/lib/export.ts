/**
 * CSV and JSON exports. The columns are modelled on the member-ledger fields of LokOS / e-Shakti (member name,
 * savings, loan outstanding, instalment paid, interest, fine, meeting date, attendance). LokOS has no public write
 * API: this is the file a bookkeeper or CRP uploads or keys in; an API integration needs the State Mission.
 *
 * CSV: UTF-8 with a BOM (Excel opens Hindi names correctly), CRLF rows, quoted when needed. A text cell that
 * starts with = + - @ (or a tab/CR) gets a leading apostrophe so a member named "=cmd" cannot run as a formula.
 */
import type { DB } from './db';
import type { FileOut } from './api';
import { ServiceError } from './errors';
import { register } from './service';

export type ExportFormat = 'csv' | 'json';

export function parseFormat(v: string | null, allowed: ExportFormat[] = ['csv', 'json']): ExportFormat {
  const f = (v ?? 'csv').toLowerCase();
  if (f !== 'csv' && f !== 'json') throw new ServiceError(400, 'format must be csv or json');
  if (!allowed.includes(f)) throw new ServiceError(400, `format must be ${allowed.join(' or ')}`);
  return f;
}

export function csvCell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: Array<Array<string | number | null | undefined>>): string {
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export const safeName = (s: string) => s.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'group';

export const MEETING_HEADER = [
  'Meeting date', 'Member no', 'Member name', 'Member name (Hindi)', 'Attendance', 'Savings (Rs)', 'Loan instalment paid (Rs)',
  'Interest (Rs)', 'Fine (Rs)', 'Total savings (Rs)', 'Loan outstanding (Rs)',
];

export function meetingExport(db: DB, meetingId: number, format: ExportFormat): FileOut {
  const r = register(db, meetingId);
  const attendance = (s: string) => (s === 'present' ? 'Present' : s === 'absent' ? 'Absent' : 'Not recorded');
  const group = safeName(r.group.name);
  const name = `${group}-${r.meeting.date}`;
  if (format === 'json') {
    return {
      contentType: 'application/json; charset=utf-8',
      filename: `${name}.json`,
      body: JSON.stringify(
        {
          group: r.group.name,
          meeting: { id: r.meeting.id, date: r.meeting.date, status: r.meeting.status, cashCounted: r.cashCounted, expectedCash: r.expected, hash: r.meeting.hash },
          totals: r.totals,
          rows: r.rows.map((x) => ({
            memberNo: x.sNo, name: x.member.nameEn, nameHi: x.member.nameHi, attendance: attendance(x.status),
            savings: x.savings, instalment: x.instalment, interest: x.interest, fine: x.fine, totalSavings: x.totalSavings, loanOutstanding: x.loanLeft,
          })),
        },
        null,
        2,
      ),
    };
  }
  return {
    contentType: 'text/csv; charset=utf-8',
    filename: `${name}.csv`,
    body: toCsv(
      MEETING_HEADER,
      r.rows.map((x) => [r.meeting.date, x.sNo, x.member.nameEn, x.member.nameHi, attendance(x.status), x.savings, x.instalment, x.interest, x.fine, x.totalSavings, x.loanLeft]),
    ),
  };
}

export const GROUP_HEADER = [
  'Member no', 'Member name', 'Member name (Hindi)', 'Savings balance (Rs)', 'Loan outstanding (Rs)', 'Loans taken', 'Loan paid out (Rs)',
  'Meetings attended', 'Meetings held', 'Loan instalments paid (Rs)', 'Interest paid (Rs)', 'Fines paid (Rs)', 'Last meeting',
];

export function groupExport(db: DB, groupId: number, format: ExportFormat): FileOut {
  const g = db.prepare('SELECT name FROM groups WHERE id = ?').get(groupId) as { name: string } | undefined;
  if (!g) throw new ServiceError(404, 'no group');
  const held = (db.prepare("SELECT COUNT(*) AS n FROM meetings WHERE group_id = ? AND status = 'closed'").get(groupId) as { n: number }).n;
  const members = db
    .prepare('SELECT id, roll_no, name_hi, name_en, savings, loan_left FROM members WHERE group_id = ? ORDER BY roll_no')
    .all(groupId) as Array<{ id: number; roll_no: number; name_hi: string; name_en: string; savings: number; loan_left: number }>;
  const agg = new Map(
    (
      db
        .prepare(
          `SELECT e.member_id AS id, SUM(CASE WHEN e.absent = 0 THEN 1 ELSE 0 END) AS attended, SUM(e.instalment) AS inst,
                  SUM(e.interest) AS interest, SUM(e.fine) AS fine, MAX(m.date) AS last
           FROM entries e JOIN meetings m ON m.id = e.meeting_id WHERE m.group_id = ? AND m.status = 'closed' GROUP BY e.member_id`,
        )
        .all(groupId) as Array<{ id: number; attended: number; inst: number; interest: number; fine: number; last: string }>
    ).map((r) => [r.id, r]),
  );
  const loans = new Map(
    (
      db
        .prepare("SELECT member_id AS id, COUNT(*) AS n, SUM(amount) AS total FROM loans WHERE group_id = ? AND status IN ('disbursed', 'closed') GROUP BY member_id")
        .all(groupId) as Array<{ id: number; n: number; total: number }>
    ).map((r) => [r.id, r]),
  );
  const rows = members.map((m) => {
    const a = agg.get(m.id);
    const l = loans.get(m.id);
    return {
      memberNo: m.roll_no, name: m.name_en, nameHi: m.name_hi, savings: m.savings, loanOutstanding: m.loan_left,
      loansTaken: l?.n ?? 0, loanPaidOut: l?.total ?? 0, attended: a?.attended ?? 0, held,
      instalmentsPaid: a?.inst ?? 0, interestPaid: a?.interest ?? 0, finesPaid: a?.fine ?? 0, lastMeeting: a?.last ?? '',
    };
  });
  const name = `${safeName(g.name)}-members`;
  if (format === 'json') {
    return { contentType: 'application/json; charset=utf-8', filename: `${name}.json`, body: JSON.stringify({ group: g.name, meetingsHeld: held, members: rows }, null, 2) };
  }
  return {
    contentType: 'text/csv; charset=utf-8',
    filename: `${name}.csv`,
    body: toCsv(
      GROUP_HEADER,
      rows.map((r) => [r.memberNo, r.name, r.nameHi, r.savings, r.loanOutstanding, r.loansTaken, r.loanPaidOut, r.attended, r.held, r.instalmentsPaid, r.interestPaid, r.finesPaid, r.lastMeeting]),
    ),
  };
}
