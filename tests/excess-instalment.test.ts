/**
 * Money must never vanish: an instalment above the loan left would clamp the loan at 0 while the
 * extra still counts as cash. The preview must stop and ask; the save must refuse.
 * Found by the Impeccable critique (P1): "पांच हज़ार किस्त" on Sunita, who owes 3,500.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDb, seedDemo, type DB } from '@/lib/db';
import { previewEntry, saveEntry, startMeeting, summary, closeMeeting, listMembers } from '@/lib/service';

let db: DB;
let tmp: string;
let meetingId: number;
const SUNITA = 1; // loan left 3500, usual instalment 500
const SUNAINA = 2; // no loan

beforeAll(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hisaab-excess-'));
  db = openDb(path.join(tmp, 't.db'));
  seedDemo(db);
  meetingId = startMeeting(db).meeting.id;
});
afterAll(() => {
  db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('instalment above the loan left', () => {
  it('preview stops with needs = excess-instalment and no read-back', () => {
    const p = previewEntry(db, meetingId, { memberId: SUNITA, text: 'पांच हज़ार किस्त' });
    expect(p.needs).toBe('excess-instalment');
    expect(p.readback).toBeNull();
    expect(p.excess).toMatchObject({ amount: 1500, loanLeft: 3500, instalment: 5000 });
    expect(p.excess!.capped.instalment).toBe(3500);
    expect(p.excess!.toSavings).toMatchObject({ instalment: 3500, savings: 1500 });
  });

  it('the save refuses an instalment above the loan left (fail closed)', () => {
    expect(() => saveEntry(db, meetingId, { memberId: SUNITA, fields: { instalment: 5000 } })).toThrow(/more than the loan left/);
  });

  it('choosing "put the extra in savings" previews and saves without losing a rupee', () => {
    const p = previewEntry(db, meetingId, { memberId: SUNITA, text: 'पांच हज़ार किस्त' });
    const chosen = previewEntry(db, meetingId, { memberId: SUNITA, fields: p.excess!.toSavings });
    expect(chosen.needs).toBeNull();
    expect(chosen.readback).not.toBeNull();
    expect(chosen.projected).toEqual({ savings: 2300 + 1500, loanLeft: 0 });
    saveEntry(db, meetingId, { memberId: SUNITA, fields: chosen.fields! });
  });

  it('a member with no loan: any instalment is all extra', () => {
    const p = previewEntry(db, meetingId, { memberId: SUNAINA, text: '200 किस्त' });
    expect(p.needs).toBe('excess-instalment');
    expect(p.excess).toMatchObject({ amount: 200, loanLeft: 0 });
    expect(p.warnings.map((w) => w.code)).toContain('instalment_no_loan');
  });

  it('cash expected equals what the books gain after close', () => {
    const s = summary(db, meetingId);
    const before = listMembers(db, 1);
    closeMeeting(db, meetingId, { force: true, checkerPin: '2468' });
    const after = listMembers(db, 1);
    const gained = after.reduce((t, m, i) => t + (m.savings - before[i].savings) + (before[i].loanLeft - m.loanLeft), 0);
    // interest and fines are income, not member balances; none were spoken here
    expect(gained).toBe(s.expected);
  });

  it('an instalment equal to the loan left is fine', () => {
    const id = startMeeting(db, '2099-01-01').meeting.id;
    const loanLeft = listMembers(db, 1).find((m) => m.id === 3)!.loanLeft; // Rekha
    const p = previewEntry(db, id, { memberId: 3, fields: { instalment: loanLeft } });
    expect(p.needs).toBeNull();
    expect(p.projected!.loanLeft).toBe(0);
  });
});
