import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_MEMBERS } from '@/lib/demo';
import { parseUtterance } from '@/lib/parse/entry';
import {
  benchRoster,
  cer,
  editDistance,
  fieldsMatch,
  normalizeText,
  percentile,
  setFields,
  summarizeRows,
  wer,
} from '../scripts/bench/score.mjs';

interface Phrase {
  id: string;
  lang: string;
  current: number;
  text: string;
  expect: { memberId: number; fields: Record<string, number | boolean> };
}
const doc = JSON.parse(readFileSync(path.join(__dirname, '../scripts/bench/phrases.json'), 'utf8')) as { phrases: Phrase[] };

describe('bench scoring: text', () => {
  it('normalizes case, punctuation, spacing and zero-width marks', () => {
    expect(normalizeText('  Sau,  BACHAT!  ')).toBe('sau bachat');
    expect(normalizeText('सौ‍ बचत।')).toBe('सौ बचत');
    expect(normalizeText(null as unknown as string)).toBe('');
  });

  it('edit distance on strings and arrays', () => {
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance([], ['a', 'b'])).toBe(2);
    expect(editDistance(['a', 'b'], [])).toBe(2);
    expect(editDistance(['a', 'b', 'c'], ['a', 'x', 'c'])).toBe(1);
  });

  it('WER counts words', () => {
    expect(wer('sau bachat', 'sau bachat')).toBe(0);
    expect(wer('sau bachat', 'sau')).toBe(0.5);
    expect(wer('sau bachat', 'sau bachat paanch sau kisht')).toBe(1.5);
    expect(wer('sau bachat', '')).toBe(1);
    expect(wer('', '')).toBe(0);
    expect(wer('', 'x')).toBe(1);
  });

  it('WER ignores punctuation and case but not digits vs words', () => {
    expect(wer('Sau bachat.', 'sau BACHAT')).toBe(0);
    expect(wer('सौ बचत', '100 बचत')).toBe(0.5);
  });

  it('CER counts characters, Indic scripts by code point', () => {
    expect(cer('abcd', 'abcd')).toBe(0);
    expect(cer('abcd', 'abxd')).toBe(0.25);
    expect(cer('सौ', 'सो')).toBe(0.5);
    expect(cer('', 'a')).toBe(1);
  });
});

describe('bench scoring: numbers', () => {
  it('percentile uses nearest rank and ignores junk', () => {
    const v = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    expect(percentile(v, 50)).toBe(50);
    expect(percentile(v, 95)).toBe(100);
    expect(percentile(v, 0)).toBe(10);
    expect(percentile([5], 95)).toBe(5);
    expect(percentile([], 50)).toBeNull();
    expect(percentile([NaN, 7], 50)).toBe(7);
    // does not reorder the caller's array
    const w = [3, 1, 2];
    percentile(w, 50);
    expect(w).toEqual([3, 1, 2]);
  });

  it('setFields keeps only set fields in a fixed order', () => {
    expect(setFields({ instalment: 500, savings: 100, fine: 0, absent: false })).toEqual({ savings: 100, instalment: 500 });
    expect(JSON.stringify(setFields({ instalment: 500, savings: 100 }))).toBe(JSON.stringify({ savings: 100, instalment: 500 }));
    expect(setFields(undefined)).toEqual({});
  });

  it('summarizeRows rolls up per engine and per language, failures count against accuracy', () => {
    const rows = [
      { lang: 'hi', wer: 0, cer: 0, ok: true, ms: 100 },
      { lang: 'hi', wer: 0.5, cer: 0.2, ok: false, ms: 300 },
      { lang: 'kn', wer: 1, cer: 1, ok: false, ms: 5, error: 'HTTP 500' },
      { lang: 'kn', wer: 0.25, cer: 0.1, ok: true, ms: 200 },
    ];
    const s = summarizeRows(rows);
    expect(s.n).toBe(4);
    expect(s.failed).toBe(1);
    expect(s.wer).toBeCloseTo((0 + 0.5 + 0.25) / 3);
    expect(s.fieldAccuracy).toBe(0.5);
    expect(s.p50).toBe(200);
    expect(s.p95).toBe(300);
    expect(s.byLang.hi).toMatchObject({ n: 2, failed: 0, fieldAccuracy: 0.5 });
    expect(s.byLang.kn).toMatchObject({ n: 2, failed: 1, fieldAccuracy: 0.5 });
    expect(s.byLang.kn.wer).toBeCloseTo(0.25);
  });

  it('summarizeRows copes with nothing', () => {
    const s = summarizeRows([]);
    expect(s).toMatchObject({ n: 0, failed: 0, wer: null, fieldAccuracy: null, p50: null, p95: null });
  });
});

describe('bench scoring: fields', () => {
  const roster = benchRoster(DEMO_MEMBERS);
  const parse = (t: string, cur: number) => parseUtterance(t, { roster, currentMemberId: cur });
  const want = { memberId: 1, fields: { savings: 100, instalment: 500 } };

  it('matches the exact member and amounts', () => {
    expect(fieldsMatch(want, parse('सौ बचत पांच सौ किस्त', 1))).toBe(true);
  });

  it('rejects a different amount, a missing field and an extra field', () => {
    expect(fieldsMatch(want, parse('सौ बचत पचास किस्त', 1))).toBe(false);
    expect(fieldsMatch(want, parse('सौ बचत', 1))).toBe(false);
    expect(fieldsMatch(want, parse('सौ बचत पांच सौ किस्त बीस जुर्माना', 1))).toBe(false);
  });

  it('rejects the wrong member', () => {
    expect(fieldsMatch(want, parse('रेखा सौ बचत पांच सौ किस्त', 1))).toBe(false);
  });

  it('rejects an utterance the parser had to ask about', () => {
    expect(fieldsMatch({ memberId: 1, fields: { savings: 100 } }, parse('सौ', 1))).toBe(false);
  });

  it('rejects a transcript that is not an entry, and a missing parse', () => {
    expect(fieldsMatch(want, parse('', 1))).toBe(false);
    expect(fieldsMatch(want, parse('ठीक है', 1))).toBe(false);
    expect(fieldsMatch(want, null)).toBe(false);
  });

  it('absent matches as a field', () => {
    expect(fieldsMatch({ memberId: 3, fields: { absent: true } }, parse('रेखा आज नहीं आई', 3))).toBe(true);
  });
});

describe('bench roster', () => {
  it('adds Lakshmi Gowda once, with her Kannada name', () => {
    const r = benchRoster(DEMO_MEMBERS);
    const l = r.filter((m: { nameEn: string }) => m.nameEn === 'Lakshmi Gowda');
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ lang: 'kn', nameLocal: 'ಲಕ್ಷ್ಮಿ ಗೌಡ' });
  });

  it('does not add her again when the demo seed already has her', () => {
    const seeded = DEMO_MEMBERS.some((m) => m.nameEn === 'Lakshmi Gowda') ? DEMO_MEMBERS : [...DEMO_MEMBERS, { nameHi: 'लक्ष्मी गौड़ा', nameEn: 'Lakshmi Gowda', nameLocal: 'ಲಕ್ಷ್ಮಿ ಗೌಡ', savings: 1, loanLeft: 0, usualInstalment: 0, lang: 'kn' as const }];
    expect(benchRoster(seeded).filter((m: { nameEn: string }) => m.nameEn === 'Lakshmi Gowda')).toHaveLength(1);
  });

  it('ids follow roll order from 1', () => {
    benchRoster(DEMO_MEMBERS).forEach((m: { id: number }, i: number) => expect(m.id).toBe(i + 1));
  });
});

describe('bench phrases.json', () => {
  const { phrases } = doc;
  const roster = benchRoster(DEMO_MEMBERS);

  it('has at least 60 phrases, in all five languages', () => {
    expect(phrases.length).toBeGreaterThanOrEqual(60);
    for (const lang of ['hi', 'mr', 'bn', 'kn', 'en']) {
      expect(phrases.filter((p) => p.lang === lang).length, lang).toBeGreaterThanOrEqual(10);
    }
  });

  it('ids are unique and filename-safe', () => {
    const ids = phrases.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z]{2}-\d{2}$/);
  });

  it('every phrase points at a real member and expects at least one field', () => {
    for (const p of phrases) {
      expect(roster.some((m: { id: number }) => m.id === p.current), p.id).toBe(true);
      expect(Object.keys(setFields(p.expect.fields)).length, p.id).toBeGreaterThan(0);
    }
  });

  it('covers every field kind', () => {
    const seen = new Set(phrases.flatMap((p) => Object.keys(setFields(p.expect.fields))));
    for (const k of ['savings', 'instalment', 'interest', 'fine', 'loanRequest', 'absent']) expect(seen.has(k), k).toBe(true);
  });

  // The bench's "reference" row. If one of these fails, the phrase or the parser is wrong, not the speech engine.
  for (const p of phrases) {
    it(`parser reads ${p.id}: ${p.text}`, () => {
      const r = parseUtterance(p.text, { roster, currentMemberId: p.current });
      expect(fieldsMatch(p.expect, r), JSON.stringify({ intent: r.intent, member: r.memberId, fields: r.fields })).toBe(true);
    });
  }
});
