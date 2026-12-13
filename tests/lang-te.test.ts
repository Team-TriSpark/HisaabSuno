/**
 * Telugu language pack (src/lib/lang/packs/te.ts). The model test file for a language pack: copy it for a new
 * language and replace the words (docs/ADDING_A_LANGUAGE.md). Everything here goes through the shared parser and
 * read-back, so it also proves the pack is wired in.
 */
import { describe, expect, it } from 'vitest';
import { answerForMember, type AnswerData } from '@/lib/answers';
import { parseHomeCommand } from '@/lib/commands';
import { langChipLabel, LANG_OPTIONS } from '@/lib/lang-names';
import { parseUtterance } from '@/lib/parse/entry';
import { judgeName } from '@/lib/parse/names';
import { parseAmount, parseNumberWords } from '@/lib/parse/numbers';
import { romanizeName } from '@/lib/parse/translit';
import { parseVote, voteQuestion, voteResult, voteUnclear } from '@/lib/parse/vote';
import { buildReadback, callName, passbookSpeech, SPEECH_LANG, warningText } from '@/lib/readback';
import { ttsPlan } from '@/lib/sarvam';
import { sttHints } from '@/lib/voice/hints';
import { SUNITA, roster } from './helpers';
import type { EntryFields, RosterMember } from '@/lib/types';

/** Demo roster plus a Telugu member, id 9. Her Devanagari and roman names are what the other scripts match against. */
const LAKSHMI = 9;
const lakshmi: RosterMember = {
  id: LAKSHMI,
  rollNo: 9,
  nameHi: 'लक्ष्मी रेड्डी',
  nameEn: 'Lakshmi Reddy',
  nameLocal: 'లక్ష్మి రెడ్డి',
  lang: 'te',
  savings: 1200,
  loanLeft: 0,
  usualInstalment: 0,
};
const R: RosterMember[] = [...roster().filter((m) => !m.nameEn.startsWith('Lakshmi')), lakshmi];
const parse = (text: string, current = LAKSHMI) => parseUtterance(text, { roster: R, currentMemberId: current });

describe('Telugu number words', () => {
  const cases: Array<[string, number]> = [
    ['సున్న', 0],
    ['ఒకటి', 1],
    ['రెండు', 2],
    ['మూడు', 3],
    ['నాలుగు', 4],
    ['ఐదు', 5],
    ['అయిదు', 5],
    ['ఆరు', 6],
    ['ఏడు', 7],
    ['ఎనిమిది', 8],
    ['తొమ్మిది', 9],
    ['పది', 10],
    // 11..19 are irregular
    ['పదకొండు', 11],
    ['పన్నెండు', 12],
    ['పదమూడు', 13],
    ['పద్నాలుగు', 14],
    ['పదిహేను', 15],
    ['పదహారు', 16],
    ['పదిహేడు', 17],
    ['పద్దెనిమిది', 18],
    ['పంతొమ్మిది', 19],
    ['ఇరవై', 20],
    // 21..99: two words, tens then unit
    ['ఇరవై ఒకటి', 21],
    ['ఇరవై ఐదు', 25],
    ['ముప్పై ఐదు', 35],
    ['ముప్ఫై ఐదు', 35],
    ['నలభై రెండు', 42],
    ['యాభై', 50],
    ['అరవై ఆరు', 66],
    ['డెబ్బై ఒకటి', 71],
    ['ఎనభై ఎనిమిది', 88],
    ['తొంభై తొమ్మిది', 99],
    // the same written as one word
    ['ఇరవైఐదు', 25],
    ['తొంభైతొమ్మిది', 99],
    // hundreds
    ['వంద', 100],
    ['నూరు', 100],
    ['ఒక వంద', 100],
    ['నూట యాభై', 150],
    ['వంద యాభై', 150],
    ['రెండు వందలు', 200],
    ['రెండొందలు', 200],
    ['మూడు వందలు', 300],
    ['ఐదు వందలు', 500],
    ['ఐదు వందల', 500],
    ['ఐదొందలు', 500],
    ['ఐదువందలు', 500],
    ['తొమ్మిది వందలు', 900],
    ['ఐదు వందల యాభై', 550],
    ['రెండు వందల ఇరవై ఐదు', 225],
    ['ఐదొందల ఇరవై ఐదు', 525],
    // thousands and above
    ['వెయ్యి', 1000],
    ['వేయి', 1000],
    ['ఒక వెయ్యి', 1000],
    ['రెండు వేలు', 2000],
    ['ఐదు వేలు', 5000],
    ['ఐదు వేల', 5000],
    ['పది వేలు', 10000],
    ['పదిహేను వందలు', 1500],
    ['వెయ్యి ఐదు వందలు', 1500],
    ['రెండు వేల ఐదు వందలు', 2500],
    ['ఒక వెయ్యి రెండు వందలు', 1200],
    ['లక్ష', 100000],
    ['రెండు లక్షలు', 200000],
    // halves
    ['ఒకటిన్నర వేలు', 1500],
    ['రెండున్నర వేలు', 2500],
    ['ఒకటిన్నర లక్షలు', 150000],
    // Telugu digits
    ['౫౦౦', 500],
    ['౧౨౦౦', 1200],
  ];
  for (const [text, value] of cases) {
    it(`${text} = ${value}`, () => expect(parseAmount(text)).toBe(value));
  }

  it('two plain numbers in a row are two numbers, not one', () => {
    expect(parseNumberWords('ఐదు ఆరు')?.value).toBe(5);
    expect(parseNumberWords('పది ఐదు')?.value).toBe(10);
  });
  it('a half with no thousand is not a whole rupee amount', () => {
    expect(parseAmount('ఒకటిన్నర')).toBeNull();
  });
  it('the tens-then-unit rule did not change the other languages', () => {
    expect(parseAmount('twenty five')).toBe(25);
    expect(parseAmount('five hundred twenty five')).toBe(525);
    expect(parseAmount('पच्चीस')).toBe(25);
    expect(parseNumberWords('बीस पाँच')?.value).toBe(20);
    expect(parseNumberWords('ಇಪ್ಪತ್ತು ಐದು')?.value).toBe(20);
  });
});

describe('Telugu entries', () => {
  const cases: Array<[string, Partial<EntryFields>]> = [
    ['వంద పొదుపు ఐదు వందలు వాయిదా', { savings: 100, instalment: 500 }],
    ['పొదుపు వంద వాయిదా ఐదు వందలు', { savings: 100, instalment: 500 }],
    ['లక్ష్మి వంద పొదుపు ఐదు వందలు వాయిదా', { savings: 100, instalment: 500 }],
    // speech-to-text often writes digits
    ['100 పొదుపు 500 వాయిదా', { savings: 100, instalment: 500 }],
    ['౧౦౦ పొదుపు ౫౦౦ వాయిదా', { savings: 100, instalment: 500 }],
    ['పొదుపు 100 వాయిదా 500', { savings: 100, instalment: 500 }],
    ['పొదుపు 100 రూపాయలు, వాయిదా 500 రూపాయలు', { savings: 100, instalment: 500 }],
    ['₹100 పొదుపు', { savings: 100 }],
    ['వంద రూపాయలు పొదుపు', { savings: 100 }],
    ['వంద రూపాయల పొదుపు', { savings: 100 }],
    ['వడ్డీ ముప్పై ఐదు', { interest: 35 }],
    ['ఈరోజు లక్ష్మి యాభై జరిమానా కట్టారు', { fine: 50 }],
    ['యాభై రూపాయలు ఫైన్', { fine: 50 }],
    ['ఒకటిన్నర వేలు వాయిదా', { instalment: 1500 }],
    ['రెండు వేలు పొదుపు', { savings: 2000 }],
    ['వంద పొదుపు యాభై వడ్డీ ఇరవై జరిమానా', { savings: 100, interest: 50, fine: 20 }],
    ['లక్ష్మి గారు ఐదు వందలు వాయిదా కట్టారు', { instalment: 500 }],
    ['కిస్తీ ఐదు వందలు', { instalment: 500 }],
    ['ఈఎంఐ 500', { instalment: 500 }],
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

  it('రాలేదు = did not come', () => {
    const r = parse('ఈరోజు లక్ష్మి రాలేదు');
    expect(r.fields).toEqual({ absent: true });
    expect(r.memberId).toBe(LAKSHMI);
  });
  it('గైర్హాజరు = absent', () => expect(parse('లక్ష్మి గైర్హాజరు').fields).toEqual({ absent: true }));

  it('అప్పు కావాలి is a loan request, అప్పు alone is not', () => {
    expect(parse('లక్ష్మికి ఐదు వేలు అప్పు కావాలి').fields).toEqual({ loanRequest: 5000 });
    expect(parse('లోన్ కావాలి ఐదు వేలు').fields).toEqual({ loanRequest: 5000 });
    expect(parse('లక్ష్మి గారికి 5000 రూపాయల రుణం కావాలి').fields).toEqual({ loanRequest: 5000 });
    expect(parse('అప్పు 500').fields.loanRequest).toBeUndefined();
  });

  it('an amount with no category and no loan is savings', () => {
    expect(parse('వంద').fields).toEqual({ savings: 100 });
  });

  it('junk gives no amount', () => {
    for (const text of ['నమస్కారం అందరికీ', 'ఈరోజు వర్షం పడుతోంది', 'పొదుపు', 'వాయిదా కట్టారు', 'లక్ష్మి గారు']) {
      const r = parse(text);
      expect(r.fields, text).toEqual({});
      expect(r.ambiguousAmount, text).toBeUndefined();
    }
  });
  it('a number word inside a longer word is not a number', () => {
    // "వందనం" (greeting) starts with వంద (100); whole tokens only
    expect(parse('వందనం').fields).toEqual({});
  });
});

describe('Telugu yes/no and commands', () => {
  for (const w of ['అవును', 'ఔను', 'సరే', 'ఓకే', 'అవును సరే']) {
    it(`${w} = confirm`, () => expect(parse(w).intent).toBe('confirm'));
  }
  for (const w of ['లేదు', 'వద్దు', 'కాదు', 'తప్పు', 'సరే కాదు']) {
    it(`${w} = reject`, () => expect(parse(w).intent).toBe('reject'));
  }
  it('లేదు, వాయిదా 400 corrects only the instalment', () => {
    const r = parse('లేదు వాయిదా నాలుగు వందలు');
    expect(r.intent).toBe('reject');
    expect(r.fields).toEqual({ instalment: 400 });
  });
  const cmds: Array<[string, string]> = [
    ['తర్వాత', 'next'],
    ['తరువాత సభ్యురాలు', 'next'],
    ['వెనక్కి', 'back'],
    ['మునుపటి', 'back'],
    ['మీటింగ్ ముగిసింది', 'end'],
    ['అయిపోయింది', 'end'],
  ];
  for (const [t, c] of cmds) {
    it(`${t} = ${c}`, () => {
      const r = parse(t);
      expect(r.intent).toBe('command');
      expect(r.command).toBe(c);
    });
  }
});

describe('Telugu names', () => {
  it('matches లక్ష్మి to her local-script name', () => {
    expect(judgeName('లక్ష్మి', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('matches the Devanagari and roman spellings too', () => {
    expect(judgeName('लक्ष्मी', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
    expect(judgeName('lakshmi', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('a long-vowel spelling and a case ending still match', () => {
    expect(judgeName('లక్ష్మీ', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
    expect(judgeName('లక్ష్మికి', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('a Telugu-script name lands on a member who only has a Devanagari name', () => {
    const r = parse('సునీత వంద పొదుపు');
    expect(r.memberId).toBe(SUNITA);
    expect(r.fields).toEqual({ savings: 100 });
    expect(parse('సునీతా 100 పొదుపు').memberId).toBe(SUNITA);
  });
  it('a stranger is not matched', () => {
    expect(judgeName('పార్వతి', R).status).toBe('none');
  });
  it('a Telugu name is romanised for the English spelling', () => {
    expect(romanizeName('లక్ష్మి రెడ్డి')).toBe('Lakshmi Reddi');
  });
});

describe('Telugu home commands', () => {
  it('a new member said in Telugu script is a Telugu member', () => {
    const r = parseHomeCommand('కొత్త సభ్యురాలు పద్మ, పొదుపు రెండు వేలు');
    expect(r).toMatchObject({ type: 'add_member', nameLocal: 'పద్మ', nameHi: 'पद्म', lang: 'te', savings: 2000 });
  });
  it('start the meeting, passbook, questions', () => {
    expect(parseHomeCommand('మీటింగ్ ప్రారంభించండి').type).toBe('start_meeting');
    expect(parseHomeCommand('లక్ష్మి పాస్‌బుక్ చూపించండి', R)).toMatchObject({ type: 'open_passbook', memberId: LAKSHMI });
    expect(parseHomeCommand('లక్ష్మి పొదుపు ఎంత', R)).toMatchObject({ type: 'ask_balance', memberId: LAKSHMI, what: 'savings' });
    expect(parseHomeCommand('ఈరోజు ఎంత జమ', R).type).toBe('ask_today');
    expect(parseHomeCommand('ఎవరి ఎంట్రీ బాకీ', R).type).toBe('ask_pending');
  });
});

describe('Telugu loan vote', () => {
  it('approve and reject words', () => {
    expect(parseVote('మంజూరు')).toBe('approve');
    expect(parseVote('అవును')).toBe('approve');
    expect(parseVote('నామంజూరు')).toBe('reject');
    expect(parseVote('వద్దు')).toBe('reject');
    expect(parseVote('మంజూరు వద్దు')).toBe('reject');
    expect(parseVote('అవును లేదు')).toBeNull();
  });
  it('the question and the result are in Telugu', () => {
    expect(voteQuestion(lakshmi, 5000).text).toBe('లక్ష్మి గారు 5,000 రూపాయల అప్పు అడిగారు. మంజూరు చేయాలా?');
    expect(voteQuestion(lakshmi, 5000).speech).toContain('5000');
    expect(voteResult(lakshmi, 5000, 'approve').text).toContain('మంజూరైంది');
    expect(voteResult(lakshmi, 5000, 'reject').text).toContain('5,000');
    expect(voteUnclear('te')).toContain('మంజూరు');
  });
});

describe('Telugu read-back', () => {
  const entry = (e: Partial<EntryFields>): EntryFields => ({ savings: 0, instalment: 0, interest: 0, fine: 0, loanRequest: 0, absent: false, ...e });
  it('speech tag, chip and picker', () => {
    expect(SPEECH_LANG.te).toBe('te-IN');
    expect(langChipLabel('te')).toBe('తెలుగు');
    expect(LANG_OPTIONS.map((o) => o.code)).toContain('te');
  });
  it('speaks with the Telugu v4 Flash voice, then Bulbul v3', () => {
    expect(ttsPlan('te-IN', {})).toEqual([
      { model: 'bulbul:v4-flash', speaker: 'kavitha_te_conversation' },
      { model: 'bulbul:v3', speaker: 'priya' },
    ]);
  });
  it('savings and instalment with a loan left', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ savings: 100, instalment: 500 }), projected: { savings: 1300, loanLeft: 800 } });
    expect(rb.lang).toBe('te');
    expect(rb.text).toBe(
      'లక్ష్మి గారు, ఈరోజు మీరు 100 రూపాయలు పొదుపు మరియు 500 రూపాయలు వాయిదా జమ చేశారు. ఇప్పుడు మీ మొత్తం పొదుపు 1,300 రూపాయలు, మిగిలిన అప్పు 800 రూపాయలు. సరేనా?',
    );
    expect(rb.speech).toContain('1300');
  });
  it('no loan left', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ savings: 100 }), projected: { savings: 1300, loanLeft: 0 } });
    expect(rb.text).toContain('అప్పు ఏమీ బాకీ లేదు');
  });
  it('absent', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ absent: true }), projected: { savings: 1300, loanLeft: 0 } });
    expect(rb.text).toBe('లక్ష్మి గారు ఈరోజు రాలేదు. సరేనా?');
  });
  it('loan request and warnings are spoken in Telugu', () => {
    const rb = buildReadback({
      member: lakshmi,
      entry: entry({ loanRequest: 5000 }),
      projected: { savings: 1200, loanLeft: 0 },
      warnings: [{ code: 'big_amount', params: { amount: 60000 } }],
    });
    expect(rb.text).toContain('5,000 రూపాయల అప్పు అడిగారు');
    expect(rb.text).toContain('60,000 రూపాయలు పెద్ద మొత్తం');
    expect(warningText({ code: 'non_integer' }, 'te')).toBe('మొత్తం స్పష్టంగా వినిపించలేదు.');
  });
  it('no Latin or Devanagari letters leak into a Telugu sentence', () => {
    const rb = buildReadback({
      member: lakshmi,
      entry: entry({ savings: 100, instalment: 200, interest: 30, fine: 50 }),
      projected: { savings: 1300, loanLeft: 800 },
    });
    expect(rb.text.replace(/[0-9,]/g, '')).not.toMatch(/[A-Za-zऀ-ॿ]/);
  });
  it('a Telugu member with only a Devanagari name is called in Telugu script', () => {
    const m: RosterMember = { ...lakshmi, nameLocal: null, nameHi: 'सुनीता देवी' };
    expect(callName(m)).toBe('సునీతా గారు');
    expect(passbookSpeech(m)).toBe('సునీతా గారు, ఇప్పుడు మీ మొత్తం పొదుపు 1200 రూపాయలు, అప్పు ఏమీ బాకీ లేదు.');
  });
  it('balance answers are in Telugu', () => {
    const data: AnswerData = { members: [{ ...lakshmi, loanLeft: 800 }], totalSavings: 0, loansOutstanding: 0, openMeeting: null, afterToday: null };
    expect(answerForMember(LAKSHMI, 'savings', data).speech).toBe('లక్ష్మి గారు, మీ మొత్తం పొదుపు 1200 రూపాయలు.');
    expect(answerForMember(LAKSHMI, 'loan', data).speech).toBe('లక్ష్మి గారు, మీ మిగిలిన అప్పు 800 రూపాయలు.');
    expect(answerForMember(LAKSHMI, 'loan', data).lang).toBe('te');
  });
  it('recognition hints carry the Telugu money words', () => {
    const h = sttHints([lakshmi], 'te');
    expect(h.slice(0, 3)).toEqual(['लक्ष्मी', 'Lakshmi', 'లక్ష్మి']);
    expect(h).toContain('పొదుపు');
    expect(h).toContain('వాయిదా');
  });
});
