/**
 * "Same as usual": the parser flags `usual`, the service / offline layer fills savings = weekly saving and
 * instalment = her usual instalment. Spoken amounts win. Never saves by itself (a read-back is still built).
 */
import { describe, expect, it } from 'vitest';
import { parseUtterance } from '@/lib/parse/entry';
import { openDb, seedDemo } from '@/lib/db';
import { meetingState, previewEntry, startMeeting } from '@/lib/service';
import { previewLocal } from '@/lib/offline/preview';
import { SUNITA, rosterWithLakshmi, LAKSHMI } from './voice-helpers';

const R = rosterWithLakshmi();
const PHRASES = [
  'हमेशा जैसा', 'पहले जैसा', 'हर बार जैसा', 'रोज़ जैसा',
  'hamesha jaisa', 'same as usual', 'usual', 'pehle jaisa',
  'हमेशा जैसे', 'हमेशा जैसे।', 'हमेशा जैसी', 'पहले जैसे', 'हमेशा वाला', 'humesha jaise', 'hamesha jaise',
  'नेहमीप्रमाणे',
  'আগের মতো', 'প্রতিবারের মতো',
  'ಯಾವಾಗಲೂ ಹಾಗೆ', 'ಎಂದಿನಂತೆ',
];

const db = openDb(':memory:');
const gid = seedDemo(db);
const { meeting } = startMeeting(db, '2026-12-12', gid);
const state = () => meetingState(db, meeting.id);
const sunita = state().members[0];
const noLoan = state().members.find((m) => m.loanLeft === 0 && m.id !== sunita.id) ?? state().members[1];

describe('parser flags usual', () => {
  for (const p of PHRASES) {
    it(`alone: ${p}`, () => {
      const r = parseUtterance(p, { roster: R, currentMemberId: SUNITA });
      expect(r.intent).toBe('entry');
      expect(r.usual).toBe(true);
      expect(r.fields).toEqual({});
      expect(r.memberId).toBe(SUNITA);
    });
  }
  it('name before the phrase', () => {
    const r = parseUtterance('लक्ष्मी हमेशा जैसा', { roster: R, currentMemberId: SUNITA });
    expect(r.usual).toBe(true);
    expect(r.memberId).toBe(LAKSHMI);
    expect(r.intent).toBe('entry');
  });
  it('name before the phrase, roman', () => {
    const r = parseUtterance('lakshmi same as usual', { roster: R, currentMemberId: SUNITA });
    expect(r.usual).toBe(true);
    expect(r.memberId).toBe(LAKSHMI);
  });
  it('spoken amount is kept for the service layer', () => {
    const r = parseUtterance('हमेशा जैसा, पर किस्त 400', { roster: R, currentMemberId: SUNITA });
    expect(r.usual).toBe(true);
    expect(r.fields).toEqual({ instalment: 400 });
  });
  it('plain entries are not flagged', () => {
    expect(parseUtterance('100 बचत', { roster: R, currentMemberId: SUNITA }).usual).toBeUndefined();
  });
  it('absent beats usual', () => {
    const r = parseUtterance('absent hamesha jaisa', { roster: R, currentMemberId: SUNITA });
    expect(r.usual).toBeUndefined();
    expect(r.fields).toEqual({ absent: true });
  });
});

describe('preview fills the usual amounts (server and offline agree)', () => {
  const both = (memberId: number, text: string, weekly?: number) => {
    const s = state();
    const server = weekly === undefined ? previewEntry(db, meeting.id, { memberId, text }) : null;
    const local = previewLocal({ group: { ...s.group, weeklySaving: weekly ?? s.group.weeklySaving }, members: s.members, entries: s.entries }, { memberId, text });
    if (server) expect(JSON.stringify(local)).toBe(JSON.stringify(server));
    return local;
  };

  for (const p of PHRASES) {
    it(`member with loan: ${p}`, () => {
      const r = both(sunita.id, p);
      expect(r.fields?.savings).toBe(state().group.weeklySaving);
      expect(r.fields?.instalment).toBe(500);
      expect(r.readback).not.toBeNull(); // still goes through the read-back and the हाँ confirm
      expect(r.needs).toBeNull();
    });
  }

  it('name plus phrase', () => {
    const r = both(noLoan.id, `${sunita.nameHi.split(' ')[0]} हमेशा जैसा`);
    expect(r.memberId).toBe(sunita.id);
    expect(r.fields?.savings).toBe(state().group.weeklySaving);
    expect(r.fields?.instalment).toBe(sunita.usualInstalment);
  });

  it('member with no loan gets instalment 0', () => {
    const r = both(noLoan.id, 'hamesha jaisa');
    expect(r.fields).toMatchObject({ savings: state().group.weeklySaving, instalment: 0 });
    expect(r.warnings.map((w) => w.code)).not.toContain('instalment_no_loan');
  });

  it('spoken instalment wins over the usual one', () => {
    const r = both(sunita.id, 'हमेशा जैसा, पर किस्त 400');
    expect(r.fields?.savings).toBe(state().group.weeklySaving);
    expect(r.fields?.instalment).toBe(400);
  });

  it('spoken savings wins too', () => {
    const r = both(sunita.id, 'usual, 200 बचत');
    expect(r.fields?.savings).toBe(200);
    expect(r.fields?.instalment).toBe(sunita.usualInstalment);
  });

  it('only savings and instalment are filled', () => {
    const r = both(sunita.id, 'usual');
    expect(r.fields).toMatchObject({ interest: 0, fine: 0, loanRequest: 0, absent: false });
  });

  it('unknown or zero weekly saving: asks, does not guess', () => {
    const r = both(sunita.id, 'हमेशा जैसा', 0);
    expect(r.fields).toBeNull();
    expect(r.readback).toBeNull();
    expect(r.warnings.map((w) => w.code)).toContain('usual_no_saving');
    expect(r.warningTexts[0].hi.length).toBeGreaterThan(0);
  });

  it('zero weekly saving but savings spoken: fine', () => {
    const r = both(sunita.id, 'usual 150 बचत', 0);
    expect(r.fields?.savings).toBe(150);
  });
});
