/**
 * Tamper-evident book. Every saved entry, loan decision and meeting close is appended to a per-group hash chain:
 *
 *   hash = sha256(prev_hash + canonical_json(payload))
 *
 * `canonical_json` has sorted keys and no spaces, so the same data always gives the same text. verifyChain()
 * re-computes the whole chain and then checks the live tables against it:
 *  - a changed, removed or re-ordered chain record breaks the hash/prev link;
 *  - an entry row that no longer matches the last chain record for its (meeting, member) is a break;
 *  - a closed meeting must match its close record (date, cash counted, balances after, cash paid out) and carry
 *    that record's hash as `meetings.hash` (the meeting seal);
 *  - a decided loan must match its last loan record (member, amount, status).
 * The first break is reported with its meeting and member.
 *
 * What it does not do: someone with full database access who also recomputes every later hash can rewrite the
 * book. It detects the honest-but-wrong edit and the quiet edit, which is what a bank or a CRP asks about.
 */
import { createHash } from 'node:crypto';
import type { DB } from './db';

export type ChainKind = 'entry' | 'close' | 'loan';

/** JSON with sorted keys and no whitespace, recursively. */
export function canonical(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o).filter((k) => o[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`;
}

export function sha256(s: string): string {
  return createHash('sha256').update(s, 'utf8').digest('hex');
}

export const chainHash = (prev: string, payload: string): string => sha256(prev + payload);

interface EntryLike {
  savings: number;
  instalment: number;
  interest: number;
  fine: number;
  loanRequest: number;
  absent: boolean;
}

export function entryPayload(meetingId: number, memberId: number, f: EntryLike) {
  return {
    kind: 'entry',
    meetingId,
    memberId,
    fields: {
      savings: f.savings,
      instalment: f.instalment,
      interest: f.interest,
      fine: f.fine,
      loanRequest: f.loanRequest,
      absent: f.absent,
    },
  };
}

/** Append one record to the group's chain. Returns its hash. Call inside the caller's transaction. */
export function appendChain(
  db: DB,
  groupId: number,
  kind: ChainKind,
  meetingId: number | null,
  memberId: number | null,
  payload: object,
): string {
  const last = db.prepare('SELECT seq, hash FROM chain WHERE group_id = ? ORDER BY seq DESC LIMIT 1').get(groupId) as
    | { seq: number; hash: string }
    | undefined;
  const prev = last?.hash ?? '';
  const text = canonical(payload);
  const hash = chainHash(prev, text);
  db.prepare(
    'INSERT INTO chain (group_id, seq, kind, meeting_id, member_id, payload, prev_hash, hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(groupId, (last?.seq ?? 0) + 1, kind, meetingId, memberId, text, prev, hash, new Date().toISOString());
  return hash;
}

interface MeetingForSeal {
  id: number;
  date: string;
  cash_counted: number | null;
  pending_at_close: number;
  /** role of the checker who approved the close ('president' | 'treasurer'); null for meetings closed without one */
  approved_by?: string | null;
}

/** What the close record says, re-built from the live tables. */
export function closePayload(db: DB, m: MeetingForSeal) {
  const rows = db
    .prepare('SELECT member_id, savings_after, loan_after FROM entries WHERE meeting_id = ? ORDER BY member_id')
    .all(m.id) as Array<{ member_id: number; savings_after: number | null; loan_after: number | null }>;
  const out = db
    .prepare("SELECT COALESCE(SUM(amount), 0) AS n FROM loans WHERE disbursed_meeting_id = ? AND status IN ('disbursed', 'closed')")
    .get(m.id) as { n: number };
  return {
    kind: 'close',
    meetingId: m.id,
    date: m.date,
    cashCounted: m.cash_counted,
    disbursed: out.n,
    pendingAtClose: m.pending_at_close,
    // only present when a checker approved, so the close records sealed before maker-checker still re-compute the same
    ...(m.approved_by ? { approvedBy: m.approved_by } : {}),
    balances: rows.map((r) => ({ memberId: r.member_id, savingsAfter: r.savings_after, loanAfter: r.loan_after })),
  };
}

/** Seal a closed meeting: append its close record and store the hash on the meeting. */
export function sealMeeting(db: DB, groupId: number, meetingId: number): string {
  const m = db.prepare('SELECT id, date, cash_counted, pending_at_close, approved_by FROM meetings WHERE id = ?').get(meetingId) as MeetingForSeal;
  const hash = appendChain(db, groupId, 'close', meetingId, null, closePayload(db, m));
  db.prepare('UPDATE meetings SET hash = ? WHERE id = ?').run(hash, meetingId);
  return hash;
}

export interface VerifyResult {
  ok: boolean;
  /** number of chain records checked */
  entries: number;
  firstBreak?: { meetingId: number | null; memberId: number | null; reason: string };
}

interface ChainRow {
  seq: number;
  kind: ChainKind;
  meeting_id: number | null;
  member_id: number | null;
  payload: string;
  prev_hash: string;
  hash: string;
}

export function verifyChain(db: DB, groupId: number): VerifyResult {
  const rows = db
    .prepare('SELECT seq, kind, meeting_id, member_id, payload, prev_hash, hash FROM chain WHERE group_id = ? ORDER BY seq')
    .all(groupId) as ChainRow[];
  const brk = (r: { meeting_id: number | null; member_id: number | null } | null, reason: string, extra?: { meetingId?: number; memberId?: number }): VerifyResult => ({
    ok: false,
    entries: rows.length,
    firstBreak: { meetingId: extra?.meetingId ?? r?.meeting_id ?? null, memberId: extra?.memberId ?? r?.member_id ?? null, reason },
  });

  const lastEntry = new Map<string, ChainRow>();
  const lastClose = new Map<number, ChainRow>();
  const lastLoan = new Map<number, ChainRow>();
  let prev = '';
  let expectSeq = 1;
  for (const r of rows) {
    if (r.seq !== expectSeq) return brk(r, 'a record is missing before this one');
    expectSeq++;
    if (r.prev_hash !== prev) return brk(r, 'the link to the earlier record is broken');
    if (chainHash(r.prev_hash, r.payload) !== r.hash) return brk(r, 'the record was changed');
    prev = r.hash;
    let p: Record<string, unknown>;
    try {
      p = JSON.parse(r.payload);
    } catch {
      return brk(r, 'the record is unreadable');
    }
    if (r.kind === 'entry') lastEntry.set(`${r.meeting_id}:${r.member_id}`, r);
    else if (r.kind === 'close' && r.meeting_id !== null) lastClose.set(r.meeting_id, r);
    else if (r.kind === 'loan' && typeof p.loanId === 'number') lastLoan.set(p.loanId, r);
  }

  const meetings = db
    .prepare('SELECT id, date, status, cash_counted, hash, pending_at_close, approved_by FROM meetings WHERE group_id = ? ORDER BY id')
    .all(groupId) as Array<MeetingForSeal & { status: string; hash: string | null }>;
  const seenEntries = new Set<string>();
  for (const m of meetings) {
    const ents = db
      .prepare('SELECT member_id, savings, instalment, interest, fine, loan_request, absent FROM entries WHERE meeting_id = ? ORDER BY member_id')
      .all(m.id) as Array<{ member_id: number; savings: number; instalment: number; interest: number; fine: number; loan_request: number; absent: number }>;
    for (const e of ents) {
      const key = `${m.id}:${e.member_id}`;
      seenEntries.add(key);
      const rec = lastEntry.get(key);
      const live = canonical(
        entryPayload(m.id, e.member_id, {
          savings: e.savings, instalment: e.instalment, interest: e.interest, fine: e.fine, loanRequest: e.loan_request, absent: e.absent === 1,
        }),
      );
      if (!rec) return brk(null, 'an entry has no record in the book', { meetingId: m.id, memberId: e.member_id });
      if (rec.payload !== live) return brk(null, 'an entry was changed after it was saved', { meetingId: m.id, memberId: e.member_id });
    }
    const close = lastClose.get(m.id);
    if (m.status === 'closed') {
      if (!close) return brk(null, 'a closed meeting has no seal', { meetingId: m.id });
      if (m.hash !== close.hash) return brk(null, 'the meeting seal does not match', { meetingId: m.id });
      if (close.payload !== canonical(closePayload(db, m))) return brk(null, 'a closed meeting was changed', { meetingId: m.id });
    } else if (close) {
      return brk(null, 'an open meeting has a seal', { meetingId: m.id });
    }
  }
  for (const [key, r] of lastEntry) {
    if (!seenEntries.has(key)) return brk(r, 'an entry was removed');
  }

  const loans = db.prepare('SELECT id, member_id, amount, status, requested_meeting_id, disbursed_meeting_id FROM loans WHERE group_id = ? ORDER BY id').all(groupId) as Array<{
    id: number; member_id: number; amount: number; status: string; requested_meeting_id: number | null; disbursed_meeting_id: number | null;
  }>;
  for (const l of loans) {
    if (l.status === 'requested') continue;
    const rec = lastLoan.get(l.id);
    const meetingId = l.disbursed_meeting_id ?? l.requested_meeting_id ?? undefined;
    if (!rec) return brk(null, 'a decided loan has no record in the book', { meetingId, memberId: l.member_id });
    const p = JSON.parse(rec.payload) as { memberId: number; amount: number; status: string };
    const status = l.status === 'closed' ? 'disbursed' : l.status;
    if (p.memberId !== l.member_id || p.amount !== l.amount || p.status !== status) {
      return brk(null, 'a loan was changed after it was decided', { meetingId, memberId: l.member_id });
    }
  }
  return { ok: true, entries: rows.length };
}

/**
 * Databases from before the book was sealed have entries and closed meetings but no chain. Seal them once, in
 * meeting order, so verify() starts clean. Only groups with no chain at all are touched. With `onlyGroupId`, just
 * that group (the real store seals each real group the first time it is opened, not all at start-up).
 */
export function backfillChain(db: DB, onlyGroupId?: number): number {
  const sql =
    'SELECT id FROM groups g WHERE NOT EXISTS (SELECT 1 FROM chain c WHERE c.group_id = g.id) AND (EXISTS (SELECT 1 FROM meetings m WHERE m.group_id = g.id) OR EXISTS (SELECT 1 FROM loans l WHERE l.group_id = g.id))';
  const groups = (onlyGroupId === undefined ? db.prepare(sql).all() : db.prepare(`${sql} AND g.id = ?`).all(onlyGroupId)) as Array<{ id: number }>;
  if (groups.length === 0) return 0;
  let n = 0;
  const tx = db.transaction(() => {
    for (const g of groups) {
      const decided = db
        .prepare("SELECT id, member_id, amount, status, disbursed_meeting_id, requested_meeting_id FROM loans WHERE group_id = ? AND status <> 'requested' ORDER BY id")
        .all(g.id) as Array<{ id: number; member_id: number; amount: number; status: string; disbursed_meeting_id: number | null; requested_meeting_id: number | null }>;
      for (const l of decided) {
        const meetingId = l.disbursed_meeting_id ?? l.requested_meeting_id;
        appendChain(db, g.id, 'loan', meetingId, l.member_id, {
          kind: 'loan', loanId: l.id, memberId: l.member_id, amount: l.amount, status: l.status === 'rejected' ? 'rejected' : 'disbursed', meetingId,
        });
        n++;
      }
      const ms = db.prepare('SELECT id, status FROM meetings WHERE group_id = ? ORDER BY id').all(g.id) as Array<{ id: number; status: string }>;
      for (const m of ms) {
        const ents = db
          .prepare('SELECT member_id, savings, instalment, interest, fine, loan_request, absent FROM entries WHERE meeting_id = ? ORDER BY member_id')
          .all(m.id) as Array<{ member_id: number; savings: number; instalment: number; interest: number; fine: number; loan_request: number; absent: number }>;
        for (const e of ents) {
          appendChain(db, g.id, 'entry', m.id, e.member_id, entryPayload(m.id, e.member_id, {
            savings: e.savings, instalment: e.instalment, interest: e.interest, fine: e.fine, loanRequest: e.loan_request, absent: e.absent === 1,
          }));
          n++;
        }
        if (m.status === 'closed') {
          sealMeeting(db, g.id, m.id);
          n++;
        }
      }
    }
  });
  tx();
  return n;
}
