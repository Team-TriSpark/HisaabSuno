/**
 * Receipt number for a confirmed entry: 6 digits taken from the hash of the LATEST 'entry' chain record for
 * (meeting, member). Digits, not letters, because it is spoken in five languages and typed on keypad phones.
 *
 * It is derived, not stored: a re-saved (corrected) entry appends a new chain record, so its receipt changes and
 * the old one stops matching. verifyReceipt() also re-checks the whole group chain, so an entry row edited behind
 * the app's back makes every receipt of that group fail (the live row no longer matches its chain record).
 */
import type { DB } from './db';
import { verifyChain } from './chain';

export type ReceiptLang = 'hi' | 'mr' | 'bn' | 'kn' | 'en';

/** 6 decimal digits from a chain hash (first 48 bits mod 1e6), zero-padded. */
export function receiptFromHash(hash: string): string {
  const n = parseInt(hash.slice(0, 12), 16) % 1_000_000;
  return String(n).padStart(6, '0');
}

/** "472913" -> "472 913" */
export function formatReceipt(code: string): string {
  return code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
}

/** What a person typed: keep digits only. Returns null unless exactly 6 digits. */
export function normalizeReceipt(v: unknown): string | null {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const d = String(v).replace(/[\s-]/g, '');
  return /^\d{6}$/.test(d) ? d : null;
}

// mr/bn/kn words: needs native review
export const RECEIPT_WORD: Record<ReceiptLang, string> = {
  hi: 'रसीद नंबर',
  mr: 'पावती क्रमांक', // needs native review
  bn: 'রসিদ নম্বর', // needs native review
  kn: 'ರಸೀದಿ ಸಂಖ್ಯೆ', // needs native review
  en: 'Receipt number',
};

/** Words to speak: the label, then the digits in groups of three ("472, 913"), digits separated so TTS reads each one. */
export function receiptSpeech(code: string, lang: ReceiptLang): string {
  const group = (s: string) => s.split('').join(' ');
  return `${RECEIPT_WORD[lang] ?? RECEIPT_WORD.hi}. ${group(code.slice(0, 3))}. ${group(code.slice(3))}.`;
}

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
