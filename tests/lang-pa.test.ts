/**
 * Punjabi (Gurmukhi) language pack (src/lib/lang/packs/pa.ts). Copied from tests/lang-te.test.ts.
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
  nameHi: 'लक्ष्मी कौर',
  nameEn: 'Lakshmi Kaur',
  nameLocal: 'ਲਕਸ਼ਮੀ ਕੌਰ',
  lang: 'pa',
  savings: 1200,
  loanLeft: 0,
  usualInstalment: 0,
};
const R: RosterMember[] = [...roster().filter((m) => !m.nameEn.startsWith('Lakshmi')), lakshmi];
const parse = (text: string, current = LAKSHMI) => parseUtterance(text, { roster: R, currentMemberId: current });

describe('Punjabi number words', () => {
  const cases: Array<[string, number]> = [
    ['ਸਿਫਰ', 0],
    ['ਇੱਕ', 1],
    ['ਇਕ', 1],
    ['ਦੋ', 2],
    ['ਤਿੰਨ', 3],
    ['ਚਾਰ', 4],
    ['ਪੰਜ', 5],
    ['ਛੇ', 6],
    ['ਸੱਤ', 7],
    ['ਅੱਠ', 8],
    ['ਨੌਂ', 9],
    ['ਨੌ', 9],
    ['ਦਸ', 10],
    ['ਗਿਆਰਾਂ', 11],
    ['ਬਾਰਾਂ', 12],
    ['ਤੇਰਾਂ', 13],
    ['ਚੌਦਾਂ', 14],
    ['ਪੰਦਰਾਂ', 15],
    ['ਸੋਲਾਂ', 16],
    ['ਸਤਾਰਾਂ', 17],
    ['ਅਠਾਰਾਂ', 18],
    ['ਉੱਨੀ', 19],
    ['ਵੀਹ', 20],
    // 21..99 are one irregular word each
    ['ਇੱਕੀ', 21],
    ['ਪੱਚੀ', 25],
    ['ਤੀਹ', 30],
    ['ਪੈਂਤੀ', 35],
    ['ਚਾਲੀ', 40],
    ['ਪੰਜਾਹ', 50],
    ['ਸੱਠ', 60],
    ['ਅੱਸੀ', 80],
    ['ਨੱਬੇ', 90],
    ['ਨੜਿੰਨਵੇਂ', 99],
    // hundreds
    ['ਸੌ', 100],
    ['ਇੱਕ ਸੌ', 100],
    ['ਸੌ ਪੰਜਾਹ', 150],
    ['ਦੋ ਸੌ', 200],
    ['ਦੋਸੌ', 200],
    ['ਤਿੰਨ ਸੌ', 300],
    ['ਪੰਜ ਸੌ', 500],
    ['ਪੰਜਸੌ', 500],
    ['ਨੌਂ ਸੌ', 900],
    ['ਪੰਜ ਸੌ ਪੰਜਾਹ', 550],
    // thousands and above
    ['ਹਜ਼ਾਰ', 1000],
    ['ਹਜਾਰ', 1000],
    ['ਇੱਕ ਹਜ਼ਾਰ', 1000],
    ['ਦੋ ਹਜ਼ਾਰ', 2000],
    ['ਪੰਜ ਹਜ਼ਾਰ', 5000],
    ['ਦਸ ਹਜ਼ਾਰ', 10000],
    ['ਦੋ ਹਜ਼ਾਰ ਪੰਜ ਸੌ', 2500],
    ['ਲੱਖ', 100000],
    ['ਦੋ ਲੱਖ', 200000],
    // halves and quarters
    ['ਡੇਢ ਹਜ਼ਾਰ', 1500],
    ['ਢਾਈ ਹਜ਼ਾਰ', 2500],
    ['ਡੇਢ ਸੌ', 150],
    ['ਢਾਈ ਸੌ', 250],
    ['ਸਾਢੇ ਤਿੰਨ ਸੌ', 350],
    ['ਸਾਢੇ ਚਾਰ ਹਜ਼ਾਰ', 4500],
    ['ਸਵਾ ਸੌ', 125],
    ['ਪੌਣੇ ਦੋ ਸੌ', 175],
    // Gurmukhi digits
    ['੫੦੦', 500],
    ['੧੨੦੦', 1200],
  ];
  for (const [text, value] of cases) {
    it(`${text} = ${value}`, () => expect(parseAmount(text)).toBe(value));
  }

  it('two plain numbers in a row are two numbers, not one', () => {
    expect(parseNumberWords('ਪੰਜ ਛੇ')?.value).toBe(5);
  });
  it('a half with no thousand is not a whole rupee amount', () => {
    expect(parseAmount('ਡੇਢ')).toBeNull();
  });
});

describe('Punjabi entries', () => {
  const cases: Array<[string, Partial<EntryFields>]> = [
    ['ਸੌ ਬੱਚਤ ਪੰਜ ਸੌ ਕਿਸ਼ਤ', { savings: 100, instalment: 500 }],
    ['ਬੱਚਤ ਸੌ ਕਿਸ਼ਤ ਪੰਜ ਸੌ', { savings: 100, instalment: 500 }],
    ['ਲਕਸ਼ਮੀ ਸੌ ਬੱਚਤ ਪੰਜ ਸੌ ਕਿਸ਼ਤ', { savings: 100, instalment: 500 }],
    ['100 ਬੱਚਤ 500 ਕਿਸ਼ਤ', { savings: 100, instalment: 500 }],
    ['੧੦੦ ਬੱਚਤ ੫੦੦ ਕਿਸ਼ਤ', { savings: 100, instalment: 500 }],
    ['ਬੱਚਤ 100 ਕਿਸ਼ਤ 500', { savings: 100, instalment: 500 }],
    ['ਬੱਚਤ 100 ਰੁਪਏ, ਕਿਸ਼ਤ 500 ਰੁਪਏ', { savings: 100, instalment: 500 }],
    ['₹100 ਬੱਚਤ', { savings: 100 }],
    ['ਸੌ ਰੁਪਏ ਬੱਚਤ', { savings: 100 }],
    // spellings Saaras may write: without addak, with or without nukta
    ['ਸੌ ਬਚਤ ਪੰਜ ਸੌ ਕਿਸਤ', { savings: 100, instalment: 500 }],
    ['ਵਿਆਜ ਪੈਂਤੀ', { interest: 35 }],
    ['ਬਿਆਜ ਪੈਂਤੀ', { interest: 35 }],
    ['ਅੱਜ ਲਕਸ਼ਮੀ ਨੇ ਪੰਜਾਹ ਜੁਰਮਾਨਾ ਭਰਿਆ', { fine: 50 }],
    ['ਪੰਜਾਹ ਰੁਪਏ ਫਾਈਨ', { fine: 50 }],
    ['ਡੇਢ ਹਜ਼ਾਰ ਕਿਸ਼ਤ', { instalment: 1500 }],
    ['ਦੋ ਹਜ਼ਾਰ ਬੱਚਤ', { savings: 2000 }],
    ['ਸੌ ਬੱਚਤ ਪੰਜਾਹ ਵਿਆਜ ਵੀਹ ਜੁਰਮਾਨਾ', { savings: 100, interest: 50, fine: 20 }],
    ['ਲਕਸ਼ਮੀ ਜੀ ਨੇ ਪੰਜ ਸੌ ਕਿਸ਼ਤ ਭਰੀ', { instalment: 500 }],
    ['ਕਿਸ਼ਤ ਪੰਜ ਸੌ', { instalment: 500 }],
    ['ਈਐਮਆਈ 500', { instalment: 500 }],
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

  it('ਗੈਰਹਾਜ਼ਰ = absent', () => {
    const r = parse('ਅੱਜ ਲਕਸ਼ਮੀ ਗੈਰਹਾਜ਼ਰ');
    expect(r.fields).toEqual({ absent: true });
    expect(r.memberId).toBe(LAKSHMI);
  });

  it('ਕਰਜ਼ਾ ਚਾਹੀਦਾ is a loan request, ਕਰਜ਼ਾ alone is not', () => {
    expect(parse('ਲਕਸ਼ਮੀ ਨੂੰ ਪੰਜ ਹਜ਼ਾਰ ਕਰਜ਼ਾ ਚਾਹੀਦਾ').fields).toEqual({ loanRequest: 5000 });
    expect(parse('ਲੋਨ ਚਾਹੀਦਾ ਪੰਜ ਹਜ਼ਾਰ').fields).toEqual({ loanRequest: 5000 });
    expect(parse('ਕਰਜਾ ਚਾਹੀਦਾ 5000 ਰੁਪਏ').fields).toEqual({ loanRequest: 5000 });
    expect(parse('ਕਰਜ਼ਾ 500').fields.loanRequest).toBeUndefined();
  });

  it('an amount with no category and no loan is savings', () => {
    expect(parse('ਸੌ').fields).toEqual({ savings: 100 });
  });

  it('junk gives no amount', () => {
    for (const text of ['ਸਤ ਸ੍ਰੀ ਅਕਾਲ ਸਭ ਨੂੰ', 'ਅੱਜ ਮੀਂਹ ਪੈ ਰਿਹਾ ਹੈ', 'ਬੱਚਤ', 'ਕਿਸ਼ਤ ਭਰੀ', 'ਲਕਸ਼ਮੀ ਜੀ']) {
      const r = parse(text);
      expect(r.fields, text).toEqual({});
      expect(r.ambiguousAmount, text).toBeUndefined();
    }
  });
});

describe('Punjabi yes/no and commands', () => {
  for (const w of ['ਹਾਂ', 'ਹਾਂ ਜੀ', 'ਠੀਕ', 'ਠੀਕ ਹੈ', 'ਸਹੀ', 'ਓਕੇ']) {
    it(`${w} = confirm`, () => expect(parse(w).intent).toBe('confirm'));
  }
  for (const w of ['ਨਹੀਂ', 'ਨਹੀ', 'ਨਾ', 'ਗਲਤ', 'ਗ਼ਲਤ']) {
    it(`${w} = reject`, () => expect(parse(w).intent).toBe('reject'));
  }
  it('ਨਹੀਂ, ਕਿਸ਼ਤ 400 corrects only the instalment', () => {
    const r = parse('ਨਹੀਂ ਕਿਸ਼ਤ ਚਾਰ ਸੌ');
    expect(r.intent).toBe('reject');
    expect(r.fields).toEqual({ instalment: 400 });
  });
  const cmds: Array<[string, string]> = [
    ['ਅਗਲਾ', 'next'],
    ['ਅਗਲਾ ਮੈਂਬਰ', 'next'],
    ['ਪਿੱਛੇ', 'back'],
    ['ਪਿਛਲਾ', 'back'],
    ['ਮੀਟਿੰਗ ਖਤਮ', 'end'],
  ];
  for (const [t, c] of cmds) {
    it(`${t} = ${c}`, () => {
      const r = parse(t);
      expect(r.intent).toBe('command');
      expect(r.command).toBe(c);
    });
  }
});

describe('Punjabi names', () => {
  it('matches ਲਕਸ਼ਮੀ to her local-script name', () => {
    expect(judgeName('ਲਕਸ਼ਮੀ', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('matches the Devanagari and roman spellings too', () => {
    expect(judgeName('लक्ष्मी', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
    expect(judgeName('lakshmi', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('a Gurmukhi-script name lands on a member who only has a Devanagari name', () => {
    const r = parse('ਸੁਨੀਤਾ ਸੌ ਬੱਚਤ');
    expect(r.memberId).toBe(SUNITA);
    expect(r.fields).toEqual({ savings: 100 });
  });
  it('a stranger is not matched', () => {
    expect(judgeName('ਪਾਰਵਤੀ', R).status).toBe('none');
  });
});

describe('Punjabi home commands', () => {
  it('a new member said in Gurmukhi script is a Punjabi member', () => {
    const r = parseHomeCommand('ਨਵੀਂ ਮੈਂਬਰ ਸਿਮਰਨ, ਬੱਚਤ ਦੋ ਹਜ਼ਾਰ');
    expect(r).toMatchObject({ type: 'add_member', nameLocal: 'ਸਿਮਰਨ', lang: 'pa', savings: 2000 });
  });
  it('start the meeting, passbook, questions', () => {
    expect(parseHomeCommand('ਮੀਟਿੰਗ ਸ਼ੁਰੂ ਕਰੋ').type).toBe('start_meeting');
    expect(parseHomeCommand('ਲਕਸ਼ਮੀ ਪਾਸਬੁੱਕ ਦਿਖਾਓ', R)).toMatchObject({ type: 'open_passbook', memberId: LAKSHMI });
    expect(parseHomeCommand('ਲਕਸ਼ਮੀ ਦੀ ਬੱਚਤ ਕਿੰਨੀ', R)).toMatchObject({ type: 'ask_balance', memberId: LAKSHMI, what: 'savings' });
    expect(parseHomeCommand('ਅੱਜ ਕਿੰਨਾ ਜਮ੍ਹਾ', R).type).toBe('ask_today');
  });
});

describe('Punjabi loan vote', () => {
  it('approve and reject words', () => {
    expect(parseVote('ਮਨਜ਼ੂਰ')).toBe('approve');
    expect(parseVote('ਮਨਜੂਰ')).toBe('approve');
    expect(parseVote('ਹਾਂ')).toBe('approve');
    expect(parseVote('ਨਾਮਨਜ਼ੂਰ')).toBe('reject');
    expect(parseVote('ਨਹੀਂ')).toBe('reject');
    expect(parseVote('ਮਨਜ਼ੂਰ ਨਹੀਂ')).toBe('reject');
  });
  it('the question and the result are in Punjabi', () => {
    expect(voteQuestion(lakshmi, 5000).text).toBe('ਲਕਸ਼ਮੀ ਜੀ ਨੇ 5,000 ਰੁਪਏ ਦਾ ਕਰਜ਼ਾ ਮੰਗਿਆ ਹੈ. ਮਨਜ਼ੂਰ ਕਰੀਏ?');
    expect(voteQuestion(lakshmi, 5000).speech).toContain('5000');
    expect(voteResult(lakshmi, 5000, 'approve').text).toContain('ਮਨਜ਼ੂਰ ਹੋ ਗਿਆ');
    expect(voteResult(lakshmi, 5000, 'reject').text).toContain('5,000');
    expect(voteUnclear('pa')).toContain('ਮਨਜ਼ੂਰ');
  });
});

describe('Punjabi read-back', () => {
  const entry = (e: Partial<EntryFields>): EntryFields => ({ savings: 0, instalment: 0, interest: 0, fine: 0, loanRequest: 0, absent: false, ...e });
  it('speech tag, chip and picker', () => {
    expect(SPEECH_LANG.pa).toBe('pa-IN');
    expect(langChipLabel('pa')).toBe('ਪੰਜਾਬੀ');
    expect(LANG_OPTIONS.map((o) => o.code)).toContain('pa');
  });
  it('speaks with the Punjabi v4 Flash voice, then Bulbul v3', () => {
    expect(ttsPlan('pa-IN', {})).toEqual([
      { model: 'bulbul:v4-flash', speaker: 'harpreet_pa_narration' },
      { model: 'bulbul:v3', speaker: 'priya' },
    ]);
  });
  it('savings and instalment with a loan left', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ savings: 100, instalment: 500 }), projected: { savings: 1300, loanLeft: 800 } });
    expect(rb.lang).toBe('pa');
    expect(rb.text).toBe(
      'ਲਕਸ਼ਮੀ ਜੀ, ਅੱਜ ਤੁਸੀਂ 100 ਰੁਪਏ ਬੱਚਤ ਅਤੇ 500 ਰੁਪਏ ਕਿਸ਼ਤ ਜਮ੍ਹਾ ਕੀਤੇ. ਹੁਣ ਤੁਹਾਡੀ ਕੁੱਲ ਬੱਚਤ 1,300 ਰੁਪਏ ਹੈ, ਬਾਕੀ ਕਰਜ਼ਾ 800 ਰੁਪਏ ਹੈ. ਠੀਕ ਹੈ?',
    );
    expect(rb.speech).toContain('1300');
  });
  it('no loan left', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ savings: 100 }), projected: { savings: 1300, loanLeft: 0 } });
    expect(rb.text).toContain('ਕੋਈ ਕਰਜ਼ਾ ਬਾਕੀ ਨਹੀਂ');
  });
  it('absent', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ absent: true }), projected: { savings: 1300, loanLeft: 0 } });
    expect(rb.text).toBe('ਲਕਸ਼ਮੀ ਜੀ ਅੱਜ ਗੈਰਹਾਜ਼ਰ ਹਨ. ਠੀਕ ਹੈ?');
  });
  it('loan request and warnings are spoken in Punjabi', () => {
    const rb = buildReadback({
      member: lakshmi,
      entry: entry({ loanRequest: 5000 }),
      projected: { savings: 1200, loanLeft: 0 },
      warnings: [{ code: 'big_amount', params: { amount: 60000 } }],
    });
    expect(rb.text).toContain('5,000 ਰੁਪਏ ਦਾ ਕਰਜ਼ਾ ਮੰਗਿਆ');
    expect(rb.text).toContain('60,000 ਰੁਪਏ ਵੱਡੀ ਰਕਮ');
    expect(warningText({ code: 'non_integer' }, 'pa')).toBe('ਰਕਮ ਸਾਫ਼ ਸੁਣਾਈ ਨਹੀਂ ਦਿੱਤੀ.');
  });
  it('no Latin or Devanagari letters leak into a Punjabi sentence', () => {
    const rb = buildReadback({
      member: lakshmi,
      entry: entry({ savings: 100, instalment: 200, interest: 30, fine: 50 }),
      projected: { savings: 1300, loanLeft: 800 },
    });
    expect(rb.text.replace(/[0-9,]/g, '')).not.toMatch(/[A-Za-zऀ-ॿ]/);
  });
  it('a Punjabi member with only a Devanagari name is called in Gurmukhi script', () => {
    const m: RosterMember = { ...lakshmi, nameLocal: null, nameHi: 'सुनीता देवी' };
    expect(callName(m)).toBe('ਸੁਨੀਤਾ ਜੀ');
    expect(passbookSpeech(m)).toBe('ਸੁਨੀਤਾ ਜੀ, ਹੁਣ ਤੁਹਾਡੀ ਕੁੱਲ ਬੱਚਤ 1200 ਰੁਪਏ ਹੈ, ਕੋਈ ਕਰਜ਼ਾ ਬਾਕੀ ਨਹੀਂ ਹੈ.');
  });
  it('balance answers are in Punjabi', () => {
    const data: AnswerData = { members: [{ ...lakshmi, loanLeft: 800 }], totalSavings: 0, loansOutstanding: 0, openMeeting: null, afterToday: null };
    expect(answerForMember(LAKSHMI, 'savings', data).speech).toBe('ਲਕਸ਼ਮੀ ਜੀ, ਤੁਹਾਡੀ ਕੁੱਲ ਬੱਚਤ 1200 ਰੁਪਏ ਹੈ.');
    expect(answerForMember(LAKSHMI, 'loan', data).speech).toBe('ਲਕਸ਼ਮੀ ਜੀ, ਤੁਹਾਡਾ ਬਾਕੀ ਕਰਜ਼ਾ 800 ਰੁਪਏ ਹੈ.');
    expect(answerForMember(LAKSHMI, 'loan', data).lang).toBe('pa');
  });
  it('recognition hints carry the Punjabi money words', () => {
    const h = sttHints([lakshmi], 'pa');
    expect(h).toContain('ਬੱਚਤ');
    expect(h).toContain('ਕਿਸ਼ਤ');
  });
});
