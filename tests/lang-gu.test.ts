/**
 * Gujarati language pack (src/lib/lang/packs/gu.ts). Copied from the Telugu model test (tests/lang-te.test.ts).
 * Everything here goes through the shared parser and read-back, so it also proves the pack is wired in.
 */
import { describe, expect, it } from 'vitest';
import { answerForMember, type AnswerData } from '@/lib/answers';
import { parseHomeCommand } from '@/lib/commands';
import { langChipLabel, LANG_OPTIONS } from '@/lib/lang-names';
import { parseUtterance } from '@/lib/parse/entry';
import { judgeName } from '@/lib/parse/names';
import { parseAmount, parseNumberWords } from '@/lib/parse/numbers';
import { parseVote, voteQuestion, voteResult, voteUnclear } from '@/lib/parse/vote';
import { buildReadback, callName, passbookSpeech, SPEECH_LANG, warningText } from '@/lib/readback';
import { ttsPlan } from '@/lib/sarvam';
import { sttHints } from '@/lib/voice/hints';
import { SUNITA, roster } from './helpers';
import type { EntryFields, RosterMember } from '@/lib/types';

const LAKSHMI = 9;
const lakshmi: RosterMember = {
  id: LAKSHMI,
  rollNo: 9,
  nameHi: 'लक्ष्मी पटेल',
  nameEn: 'Lakshmi Patel',
  nameLocal: 'લક્ષ્મી પટેલ',
  lang: 'gu',
  savings: 1200,
  loanLeft: 0,
  usualInstalment: 0,
};
const R: RosterMember[] = [...roster().filter((m) => !m.nameEn.startsWith('Lakshmi')), lakshmi];
const parse = (text: string, current = LAKSHMI) => parseUtterance(text, { roster: R, currentMemberId: current });

describe('Gujarati number words', () => {
  const cases: Array<[string, number]> = [
    ['શૂન્ય', 0],
    ['એક', 1],
    ['બે', 2],
    ['ત્રણ', 3],
    ['ચાર', 4],
    ['પાંચ', 5],
    ['છ', 6],
    ['સાત', 7],
    ['આઠ', 8],
    ['નવ', 9],
    ['દસ', 10],
    ['અગિયાર', 11],
    ['બાર', 12],
    ['તેર', 13],
    ['ચૌદ', 14],
    ['પંદર', 15],
    ['સોળ', 16],
    ['સત્તર', 17],
    ['અઢાર', 18],
    ['ઓગણીસ', 19],
    ['વીસ', 20],
    // 21..99: one irregular word each
    ['પચીસ', 25],
    ['પચ્ચીસ', 25],
    ['ત્રીસ', 30],
    ['પાંત્રીસ', 35],
    ['ચાલીસ', 40],
    ['ચાળીસ', 40],
    ['બેતાલીસ', 42],
    ['પચાસ', 50],
    ['સાઠ', 60],
    ['છાસઠ', 66],
    ['સિત્તેર', 70],
    ['એંસી', 80],
    ['અઠ્યાસી', 88],
    ['નેવું', 90],
    ['નવ્વાણું', 99],
    // hundreds
    ['સો', 100],
    ['એકસો', 100],
    ['એક સો', 100],
    ['સો પચાસ', 150],
    ['બસો', 200],
    ['બે સો', 200],
    ['ત્રણસો', 300],
    ['ત્રણ સો', 300],
    ['ચારસો', 400],
    ['પાંચસો', 500],
    ['પાંચ સો', 500],
    ['છસો', 600],
    ['સાતસો', 700],
    ['આઠસો', 800],
    ['નવસો', 900],
    ['પાંચસો પચાસ', 550],
    ['બસો પચીસ', 225],
    // thousands and above
    ['હજાર', 1000],
    ['એક હજાર', 1000],
    ['બે હજાર', 2000],
    ['પાંચ હજાર', 5000],
    ['દસ હજાર', 10000],
    ['બે હજાર પાંચસો', 2500],
    ['એક લાખ', 100000],
    ['બે લાખ', 200000],
    // halves and quarters
    ['દોઢ હજાર', 1500],
    ['અઢી હજાર', 2500],
    ['દોઢ લાખ', 150000],
    ['સાડા ત્રણ હજાર', 3500],
    ['સવા સો', 125],
    ['પોણા બસો', 175],
    // Gujarati digits
    ['૫૦૦', 500],
    ['૧૨૦૦', 1200],
  ];
  for (const [text, value] of cases) {
    it(`${text} = ${value}`, () => expect(parseAmount(text)).toBe(value));
  }

  it('two plain numbers in a row are two numbers, not one', () => {
    expect(parseNumberWords('પાંચ છ')?.value).toBe(5);
    expect(parseNumberWords('દસ પાંચ')?.value).toBe(10);
  });
  it('a half with no thousand is not a whole rupee amount', () => {
    expect(parseAmount('દોઢ')).toBeNull();
  });
});

describe('Gujarati entries', () => {
  const cases: Array<[string, Partial<EntryFields>]> = [
    ['સો બચત પાંચસો હપ્તો', { savings: 100, instalment: 500 }],
    ['બચત સો હપ્તો પાંચસો', { savings: 100, instalment: 500 }],
    ['લક્ષ્મી સો બચત પાંચસો હપ્તો', { savings: 100, instalment: 500 }],
    ['100 બચત 500 હપ્તો', { savings: 100, instalment: 500 }],
    ['૧૦૦ બચત ૫૦૦ હપ્તો', { savings: 100, instalment: 500 }],
    ['બચત 100 હપ્તો 500', { savings: 100, instalment: 500 }],
    ['બચત 100 રૂપિયા, હપ્તો 500 રૂપિયા', { savings: 100, instalment: 500 }],
    ['₹100 બચત', { savings: 100 }],
    ['સો રૂપિયા બચત', { savings: 100 }],
    ['વ્યાજ પાંત્રીસ', { interest: 35 }],
    ['આજે લક્ષ્મી પચાસ દંડ ભર્યો', { fine: 50 }],
    ['પચાસ રૂપિયા ફાઇન', { fine: 50 }],
    ['દોઢ હજાર હપ્તો', { instalment: 1500 }],
    ['બે હજાર બચત', { savings: 2000 }],
    ['સો બચત પચાસ વ્યાજ વીસ દંડ', { savings: 100, interest: 50, fine: 20 }],
    ['લક્ષ્મી બેન પાંચસો હપ્તો ભર્યો', { instalment: 500 }],
    ['કિસ્ત પાંચસો', { instalment: 500 }],
    ['ઇએમઆઇ 500', { instalment: 500 }],
  ];
  for (const [text, fields] of cases) {
    it(text, () => {
      const r = parse(text);
      expect(r.intent).toBe('entry');
      expect(r.fields).toEqual(fields);
      expect(r.memberId).toBe(LAKSHMI);
      expect(r.ambiguousAmount).toBeUndefined();
    });
  }

  it('ગેરહાજર = absent', () => {
    const r = parse('આજે લક્ષ્મી ગેરહાજર');
    expect(r.fields).toEqual({ absent: true });
    expect(r.memberId).toBe(LAKSHMI);
  });

  it('લોન જોઈએ is a loan request, લોન alone is not', () => {
    expect(parse('લક્ષ્મીને પાંચ હજાર લોન જોઈએ').fields).toEqual({ loanRequest: 5000 });
    expect(parse('લોન જોઇએ પાંચ હજાર').fields).toEqual({ loanRequest: 5000 });
    expect(parse('લક્ષ્મી બેનને 5000 રૂપિયાનું ધિરાણ જોઈએ').fields).toEqual({ loanRequest: 5000 });
    expect(parse('લોન 500').fields.loanRequest).toBeUndefined();
  });

  it('an amount with no category and no loan is savings', () => {
    expect(parse('સો').fields).toEqual({ savings: 100 });
  });

  it('Marathi/Hindi speech written in Gujarati script still files under the right heading', () => {
    // Saaras auto-detect wrote "હપ્તા" for Marathi हप्ता
    expect(parse('પાંચસો હપ્તા').fields).toEqual({ instalment: 500 });
  });

  it('junk gives no amount', () => {
    for (const text of ['નમસ્તે બધાને', 'આજે વરસાદ પડે છે', 'બચત', 'હપ્તો ભર્યો', 'લક્ષ્મી બેન']) {
      const r = parse(text);
      expect(r.fields, text).toEqual({});
      expect(r.ambiguousAmount, text).toBeUndefined();
    }
  });
});

describe('Gujarati yes/no and commands', () => {
  for (const w of ['હા', 'બરાબર', 'સાચું', 'ઓકે', 'હા બરાબર']) {
    it(`${w} = confirm`, () => expect(parse(w).intent).toBe('confirm'));
  }
  for (const w of ['ના', 'નહીં', 'ખોટું', 'ના ખોટું']) {
    it(`${w} = reject`, () => expect(parse(w).intent).toBe('reject'));
  }
  it('ના, હપ્તો 400 corrects only the instalment', () => {
    const r = parse('ના હપ્તો ચારસો');
    expect(r.intent).toBe('reject');
    expect(r.fields).toEqual({ instalment: 400 });
  });
  const cmds: Array<[string, string]> = [
    ['આગળ', 'next'],
    ['આગલા સભ્ય', 'next'],
    ['પાછળ', 'back'],
    ['મીટિંગ પૂરી', 'end'],
  ];
  for (const [t, c] of cmds) {
    it(`${t} = ${c}`, () => {
      const r = parse(t);
      expect(r.intent).toBe('command');
      expect(r.command).toBe(c);
    });
  }
});

describe('Gujarati names', () => {
  it('matches લક્ષ્મી to her local-script name', () => {
    expect(judgeName('લક્ષ્મી', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('matches the Devanagari and roman spellings too', () => {
    expect(judgeName('लक्ष्मी', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
    expect(judgeName('lakshmi', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('a long-vowel spelling and a case ending still match', () => {
    expect(judgeName('લક્ષ્મિ', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
    expect(judgeName('લક્ષ્મીને', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('a Gujarati-script name lands on a member who only has a Devanagari name', () => {
    const r = parse('સુનિતા સો બચત');
    expect(r.memberId).toBe(SUNITA);
    expect(r.fields).toEqual({ savings: 100 });
  });
  it('a stranger is not matched', () => {
    expect(judgeName('પાર્વતી', R).status).toBe('none');
  });
});

describe('Gujarati home commands', () => {
  it('start the meeting, passbook, questions', () => {
    expect(parseHomeCommand('મીટિંગ શરૂ કરો').type).toBe('start_meeting');
    expect(parseHomeCommand('લક્ષ્મી પાસબુક બતાવો', R)).toMatchObject({ type: 'open_passbook', memberId: LAKSHMI });
    expect(parseHomeCommand('લક્ષ્મી બચત કેટલી', R)).toMatchObject({ type: 'ask_balance', memberId: LAKSHMI, what: 'savings' });
  });
});

describe('Gujarati loan vote', () => {
  it('approve and reject words', () => {
    expect(parseVote('મંજૂર')).toBe('approve');
    expect(parseVote('હા')).toBe('approve');
    expect(parseVote('નામંજૂર')).toBe('reject');
    expect(parseVote('ના')).toBe('reject');
    expect(parseVote('હા ના')).toBeNull();
  });
  it('the question and the result are in Gujarati', () => {
    expect(voteQuestion(lakshmi, 5000).text).toBe('લક્ષ્મી બેન એ 5,000 રૂપિયાની લોન માંગી છે. મંજૂર કરવી છે?');
    expect(voteQuestion(lakshmi, 5000).speech).toContain('5000');
    expect(voteResult(lakshmi, 5000, 'approve').text).toContain('મંજૂર થઈ');
    expect(voteResult(lakshmi, 5000, 'reject').text).toContain('5,000');
    expect(voteUnclear('gu')).toContain('મંજૂર');
  });
});

describe('Gujarati read-back', () => {
  const entry = (e: Partial<EntryFields>): EntryFields => ({ savings: 0, instalment: 0, interest: 0, fine: 0, loanRequest: 0, absent: false, ...e });
  it('speech tag, chip and picker', () => {
    expect(SPEECH_LANG.gu).toBe('gu-IN');
    expect(langChipLabel('gu')).toBe('ગુજરાતી');
    expect(LANG_OPTIONS.map((o) => o.code)).toContain('gu');
  });
  it('speaks with the Gujarati v4 Flash voice, then Bulbul v3', () => {
    expect(ttsPlan('gu-IN', {})).toEqual([
      { model: 'bulbul:v4-flash', speaker: 'pooja_gu_conversational' },
      { model: 'bulbul:v3', speaker: 'priya' },
    ]);
  });
  it('savings and instalment with a loan left', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ savings: 100, instalment: 500 }), projected: { savings: 1300, loanLeft: 800 } });
    expect(rb.lang).toBe('gu');
    expect(rb.text).toBe(
      'લક્ષ્મી બેન, આજે તમે 100 રૂપિયા બચત અને 500 રૂપિયા હપ્તો જમા કર્યા. હવે તમારી કુલ બચત 1,300 રૂપિયા છે, બાકી લોન 800 રૂપિયા છે. બરાબર છે?',
    );
    expect(rb.speech).toContain('1300');
  });
  it('no loan left', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ savings: 100 }), projected: { savings: 1300, loanLeft: 0 } });
    expect(rb.text).toContain('કોઈ લોન બાકી નથી');
  });
  it('absent', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ absent: true }), projected: { savings: 1300, loanLeft: 0 } });
    expect(rb.text).toBe('લક્ષ્મી બેન આજે ગેરહાજર છે. બરાબર છે?');
  });
  it('loan request and warnings are spoken in Gujarati', () => {
    const rb = buildReadback({
      member: lakshmi,
      entry: entry({ loanRequest: 5000 }),
      projected: { savings: 1200, loanLeft: 0 },
      warnings: [{ code: 'big_amount', params: { amount: 60000 } }],
    });
    expect(rb.text).toContain('5,000 રૂપિયાની લોન માંગી છે');
    expect(rb.text).toContain('60,000 રૂપિયા મોટી રકમ');
    expect(warningText({ code: 'non_integer' }, 'gu')).toBe('રકમ સ્પષ્ટ સંભળાઈ નથી.');
  });
  it('no Latin or Devanagari letters leak into a Gujarati sentence', () => {
    const rb = buildReadback({
      member: lakshmi,
      entry: entry({ savings: 100, instalment: 200, interest: 30, fine: 50 }),
      projected: { savings: 1300, loanLeft: 800 },
    });
    expect(rb.text.replace(/[0-9,]/g, '')).not.toMatch(/[A-Za-zऀ-ॿ]/);
  });
  it('a Gujarati member with only a Devanagari name is called in Gujarati script', () => {
    const m: RosterMember = { ...lakshmi, nameLocal: null, nameHi: 'सुनीता देवी' };
    expect(callName(m)).toBe('સુનીતા બેન');
    expect(passbookSpeech(m)).toBe('સુનીતા બેન, હવે તમારી કુલ બચત 1200 રૂપિયા છે, કોઈ લોન બાકી નથી.');
  });
  it('balance answers are in Gujarati', () => {
    const data: AnswerData = { members: [{ ...lakshmi, loanLeft: 800 }], totalSavings: 0, loansOutstanding: 0, openMeeting: null, afterToday: null };
    expect(answerForMember(LAKSHMI, 'savings', data).speech).toBe('લક્ષ્મી બેન, તમારી કુલ બચત 1200 રૂપિયા છે.');
    expect(answerForMember(LAKSHMI, 'loan', data).speech).toBe('લક્ષ્મી બેન, તમારી બાકી લોન 800 રૂપિયા છે.');
    expect(answerForMember(LAKSHMI, 'loan', data).lang).toBe('gu');
  });
  it('recognition hints carry the Gujarati money words', () => {
    const h = sttHints([lakshmi], 'gu');
    expect(h.slice(0, 3)).toEqual(['लक्ष्मी', 'Lakshmi', 'લક્ષ્મી']);
    expect(h).toContain('બચત');
    expect(h).toContain('હપ્તો');
  });
});
