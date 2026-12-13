/** Receipt numbers: derivation, save/re-save/replay, listings, verification and tamper detection. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDb, type DB } from '@/lib/db';
import { formatReceipt, normalizeReceipt, receiptFromHash, receiptSpeech, RECEIPT_WORD } from '@/lib/receipt';
import { verifyReceipt } from '@/lib/receipt-verify';
import { listEntries, listMembers, passbook, saveEntry, startMeeting, closeMeeting } from '@/lib/service';

describe('receipt derivation', () => {
  it('is 6 digits from the first 12 hex chars mod 1e6, zero-padded', () => {
    expect(receiptFromHash('ffffffffffff' + '0'.repeat(52))).toBe(String(0xffffffffffff % 1_000_000).padStart(6, '0'));
    expect(receiptFromHash('0'.repeat(64))).toBe('000000');
    expect(receiptFromHash('a'.repeat(64))).toMatch(/^\d{6}$/);
  });
  it('formats, normalises and speaks in groups of three', () => {
    expect(formatReceipt('472913')).toBe('472 913');
    expect(normalizeReceipt('472 913')).toBe('472913');
    expect(normalizeReceipt('47291')).toBeNull();
    expect(normalizeReceipt('47291a')).toBeNull();
    expect(receiptSpeech('472913', 'en')).toBe('Receipt number. 4 7 2. 9 1 3.');
    for (const l of ['hi', 'mr', 'bn', 'kn', 'en'] as const) expect(RECEIPT_WORD[l].length).toBeGreaterThan(3);
  });
});

describe('receipts on saves', () => {
  let db: DB;
  let mid: number;
  let m1: number;
  let m2: number;
  beforeEach(() => {
    db = openDb(':memory:');
    mid = startMeeting(db, undefined, 1).meeting.id;
    [m1, m2] = listMembers(db, 1).map((m) => m.id);
  });
  afterEach(() => db.close());

  it('save returns a receipt that verifies', () => {
    const r = saveEntry(db, mid, { memberId: m1, fields: { savings: 100 } });
    expect(r.receipt).toMatch(/^\d{6}$/);
    expect(listEntries(db, mid).find((e) => e.memberId === m1)!.receipt).toBe(r.receipt);
    const v = verifyReceipt(db, 1, m1, mid, r.receipt);
    expect(v.ok).toBe(true);
    expect(v.entry?.savings).toBe(100);
  });

  it('a re-save changes the receipt and the old one fails', () => {
    const a = saveEntry(db, mid, { memberId: m1, fields: { savings: 100 } }).receipt;
    const b = saveEntry(db, mid, { memberId: m1, fields: { savings: 200 } }).receipt;
    expect(b).not.toBe(a);
    expect(verifyReceipt(db, 1, m1, mid, b).ok).toBe(true);
    expect(verifyReceipt(db, 1, m1, mid, a).ok).toBe(false);
  });

  it('a receipt does not verify for another member or meeting', () => {
    const a = saveEntry(db, mid, { memberId: m1, fields: { savings: 100 } }).receipt;
    saveEntry(db, mid, { memberId: m2, fields: { savings: 100 } });
    expect(verifyReceipt(db, 1, m2, mid, a).ok).toBe(false);
    expect(verifyReceipt(db, 1, m1, mid + 99, a).ok).toBe(false);
    expect(verifyReceipt(db, 1, m1, mid, 'abc').ok).toBe(false);
  });

  it('a duplicate clientId returns the same receipt and adds no chain record', () => {
    const n = () => (db.prepare('SELECT COUNT(*) AS n FROM chain WHERE group_id = 1').get() as { n: number }).n;
    const first = saveEntry(db, mid, { memberId: m1, fields: { savings: 100 }, clientId: 'abcdefgh-1' });
    const before = n();
    const again = saveEntry(db, mid, { memberId: m1, fields: { savings: 100 }, clientId: 'abcdefgh-1' });
    expect(again.duplicate).toBe(true);
    expect(again.receipt).toBe(first.receipt);
    expect(n()).toBe(before);
  });

  it('tampering with the entries table makes the receipt fail', () => {
    const a = saveEntry(db, mid, { memberId: m1, fields: { savings: 100 } }).receipt;
    expect(verifyReceipt(db, 1, m1, mid, a).ok).toBe(true);
    db.prepare('UPDATE entries SET savings = 900 WHERE meeting_id = ? AND member_id = ?').run(mid, m1);
    const v = verifyReceipt(db, 1, m1, mid, a);
    expect(v.ok).toBe(false);
    expect(v.reason).toMatch(/does not verify/);
  });

  it('passbook history rows carry the receipt of the closed meeting', () => {
    for (const m of listMembers(db, 1)) saveEntry(db, mid, { memberId: m.id, fields: { savings: 50 } });
    const rec = listEntries(db, mid).find((e) => e.memberId === m1)!.receipt;
    closeMeeting(db, mid, { checkerPin: '2468' });
    const row = passbook(db, m1).history.find((h) => h.meetingId === mid)!;
    expect(row.receipt).toBe(rec);
    // seeded history rows have receipts too
    expect(passbook(db, m1).history.every((h) => /^\d{6}$/.test(h.receipt ?? ''))).toBe(true);
  });
});
