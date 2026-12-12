/**
 * Loads one group's closed meetings from the database into the pure score module, and builds the per-group
 * summary the CRP cluster view shows. The maths lives in score.ts; this file only reads and shapes data.
 */
import type { DB } from './db';
import { localIso, daysBetween } from './dates';
import { disbursedByMember } from './loans';
import { expectedCash, meetingTotals, type StoredEntry } from './ledger';
import { computeScore, newestMeetings, overdueMembers, WINDOW, type Score, type ScoreInput, type ScoreMeeting } from './score';

interface MemberRow {
  id: number;
  name_hi: string;
  name_en: string;
  savings: number;
  loan_left: number;
  usual_instalment: number;
}

export function loadScoreInput(db: DB, groupId: number, today: string = localIso(new Date())): ScoreInput {
  const g = db.prepare('SELECT weekly_saving FROM groups WHERE id = ?').get(groupId) as { weekly_saving: number } | undefined;
  const members = db
    .prepare('SELECT id, name_hi, name_en, savings, loan_left, usual_instalment FROM members WHERE group_id = ? ORDER BY roll_no')
    .all(groupId) as MemberRow[];
  const usual = new Map(members.map((m) => [m.id, m.usual_instalment]));
  const closed = db
    .prepare("SELECT id, date, cash_counted, pending_at_close FROM meetings WHERE group_id = ? AND status = 'closed' ORDER BY date DESC, id DESC LIMIT 60")
    .all(groupId) as Array<{ id: number; date: string; cash_counted: number | null; pending_at_close: number }>;

  const meetings: ScoreMeeting[] = [];
  const borrowed = new Set<number>();
  for (const m of closed.slice(0, WINDOW)) {
    const rows = db
      .prepare('SELECT member_id, savings, instalment, interest, fine, loan_request, absent, loan_after FROM entries WHERE meeting_id = ?')
      .all(m.id) as Array<{ member_id: number; savings: number; instalment: number; interest: number; fine: number; loan_request: number; absent: number; loan_after: number | null }>;
    const out = disbursedByMember(db, m.id);
    for (const id of out.keys()) borrowed.add(id);
    const stored: StoredEntry[] = rows.map((r) => ({
      memberId: r.member_id, savings: r.savings, instalment: r.instalment, interest: r.interest, fine: r.fine, loanRequest: r.loan_request, absent: r.absent === 1,
    }));
    const disbursed = [...out.values()].reduce((a, b) => a + b, 0);
    const expected = expectedCash(meetingTotals(stored, disbursed));
    meetings.push({
      date: m.date,
      cashMatch: m.cash_counted !== null && m.cash_counted === expected,
      pending: m.pending_at_close,
      entries: rows.map((r) => {
        const loanBefore = r.loan_after === null ? 0 : r.loan_after + r.instalment - (out.get(r.member_id) ?? 0);
        const u = usual.get(r.member_id) ?? 0;
        return {
          memberId: r.member_id,
          absent: r.absent === 1,
          savings: r.savings,
          instalment: r.instalment,
          due: u > 0 && loanBefore > 0 ? Math.min(u, loanBefore) : 0,
        };
      }),
    });
  }
  return {
    today,
    weeklySaving: g?.weekly_saving ?? 0,
    members: members.map((m) => ({ id: m.id, nameHi: m.name_hi, nameEn: m.name_en, savings: m.savings, loanLeft: m.loan_left })),
    meetings,
    meetingDates: closed.map((m) => m.date),
    borrowedInWindow: [...borrowed],
  };
}

export function groupScore(db: DB, groupId: number, today?: string): Score {
  return computeScore(loadScoreInput(db, groupId, today));
}

export interface ClusterRow {
  id: number;
  name: string;
  village: string;
  lastMeeting: string | null;
  score: number;
  grade: 'A' | 'B' | 'C';
  /** closed meetings among the newest 4 whose counted cash did not match (or was not counted) */
  cashMismatches: number;
  /** members who still owe money and were late with the instalment in 2 or more of the newest 4 meetings */
  overdueMembers: number;
  overdueNames: Array<{ nameHi: string; nameEn: string }>;
  own: boolean;
  /** higher = visit sooner; the list is sorted by it */
  needsVisit: number;
}

export function clusterRow(db: DB, groupId: number, own: boolean, today: string = localIso(new Date())): ClusterRow {
  const g = db.prepare('SELECT id, name, village FROM groups WHERE id = ?').get(groupId) as { id: number; name: string; village: string | null };
  const input = loadScoreInput(db, groupId, today);
  const score = computeScore(input);
  const newest = newestMeetings(input);
  const lastMeeting = newest.length ? newest[0].date : null;
  const cashMismatches = newest.slice(0, 4).filter((m) => !m.cashMatch).length;
  const overdue = overdueMembers(input);
  const stale = lastMeeting ? Math.max(0, Math.min(60, daysBetween(lastMeeting, today))) : 60;
  const needsVisit = Math.round(100 - score.total + 10 * cashMismatches + 8 * overdue.length + stale / 2 + (lastMeeting ? 0 : 50));
  return {
    id: g.id,
    name: g.name,
    village: g.village ?? '',
    lastMeeting,
    score: score.total,
    grade: score.grade,
    cashMismatches,
    overdueMembers: overdue.length,
    overdueNames: overdue.map((m) => ({ nameHi: m.nameHi, nameEn: m.nameEn })),
    own,
    needsVisit,
  };
}

/** The visitor's own group and the shared cluster groups, most in need of a visit first. Read-only. */
/** `clusterDb` holds the shared cluster groups (the local store); the own group may live in another store (a real group). */
export function clusterView(db: DB, ownGroupId: number, today?: string, clusterDb: DB = db): ClusterRow[] {
  const ids = (clusterDb.prepare("SELECT id FROM groups WHERE kind = 'cluster' ORDER BY id").all() as Array<{ id: number }>).map((r) => r.id);
  const sameStore = clusterDb === db;
  const rows = [
    clusterRow(db, ownGroupId, true, today),
    ...ids.filter((id) => !sameStore || id !== ownGroupId).map((id) => clusterRow(clusterDb, id, false, today)),
  ];
  return rows.sort((a, b) => b.needsVisit - a.needsVisit || a.id - b.id);
}
