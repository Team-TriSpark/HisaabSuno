/** Receipt look-ups and verification against the database and the hash chain (server only; the pure parts are in receipt.ts). */
import type { DB } from './db';
import { verifyChain } from './chain';
import { normalizeReceipt, receiptFromHash } from './receipt';

/** Latest 'entry' chain hash per member for one meeting (one query). */
export function receiptsForMeeting(db: DB, groupId: number, meetingId: number): Map<number, string> {
  const rows = db
    .prepare("SELECT member_id, hash FROM chain WHERE group_id = ? AND kind = 'entry' AND meeting_id = ? ORDER BY seq")
    .all(groupId, meetingId) as Array<{ member_id: number; hash: string }>;
  const out = new Map<number, string>();
  for (const r of rows) out.set(r.member_id, receiptFromHash(r.hash));
  return out;
}

/** Latest receipt per meeting for one member (one query). */
export function receiptsForMember(db: DB, groupId: number, memberId: number): Map<number, string> {
  const rows = db
    .prepare("SELECT meeting_id, hash FROM chain WHERE group_id = ? AND kind = 'entry' AND member_id = ? ORDER BY seq")
    .all(groupId, memberId) as Array<{ meeting_id: number; hash: string }>;
  const out = new Map<number, string>();
  for (const r of rows) out.set(r.meeting_id, receiptFromHash(r.hash));
  return out;
}

export interface ReceiptCheck {
  ok: boolean;
  reason: string;
  entry?: { savings: number; instalment: number; interest: number; fine: number; loanRequest: number; absent: boolean };
}

export function verifyReceipt(db: DB, groupId: number, memberId: number, meetingId: number, code: unknown): ReceiptCheck {
  const want = normalizeReceipt(code);
  if (!want) return { ok: false, reason: 'a receipt number is 6 digits' };
  const rec = db
    .prepare("SELECT hash, payload FROM chain WHERE group_id = ? AND kind = 'entry' AND meeting_id = ? AND member_id = ? ORDER BY seq DESC LIMIT 1")
    .get(groupId, meetingId, memberId) as { hash: string; payload: string } | undefined;
  if (!rec) return { ok: false, reason: 'no entry for this member in this meeting' };
  if (receiptFromHash(rec.hash) !== want) return { ok: false, reason: 'this number does not match the latest entry (it may have been corrected)' };
  const book = verifyChain(db, groupId);
  if (!book.ok) return { ok: false, reason: `the book does not verify: ${book.firstBreak?.reason ?? 'broken'}` };
  const f = (JSON.parse(rec.payload) as { fields: NonNullable<ReceiptCheck['entry']> }).fields;
  return { ok: true, reason: 'the entry matches its record and the book is intact', entry: f };
}
