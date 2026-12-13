/**
 * Odia language pack (src/lib/lang/packs/od.ts). Everything here goes through the shared parser and read-back, so it
 * also proves the pack is wired in. Odia is "od-IN" for Sarvam and "or-IN" for browsers.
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

/** Demo roster plus an Odia member, id 9. Her Devanagari and roman names are what the other scripts match against. */
const LAKSHMI = 9;
const lakshmi: RosterMember = {
  id: LAKSHMI,
  rollNo: 9,
  nameHi: 'लक्ष्मी पटनायक',
  nameEn: 'Lakshmi Patnaik',
  nameLocal: 'ଲକ୍ଷ୍ମୀ ପଟ୍ଟନାୟକ',
  lang: 'od',
  savings: 1200,
  loanLeft: 0,
  usualInstalment: 0,
};
const R: RosterMember[] = [...roster().filter((m) => !m.nameEn.startsWith('Lakshmi')), lakshmi];
const parse = (text: string, current = LAKSHMI) => parseUtterance(text, { roster: R, currentMemberId: current });

describe('Odia number words', () => {
  const cases: Array<[string, number]> = [
    ['ଶୂନ୍ୟ', 0],
    ['ଏକ', 1],
    ['ଦୁଇ', 2],
    ['ତିନି', 3],
    ['ଚାରି', 4],
    ['ପାଞ୍ଚ', 5],
    ['ଛଅ', 6],
    ['ସାତ', 7],
    ['ଆଠ', 8],
    ['ନଅ', 9],
    ['ଦଶ', 10],
    ['ଏଗାର', 11],
    ['ବାର', 12],
    ['ତେର', 13],
    ['ଚଉଦ', 14],
    ['ପନ୍ଦର', 15],
    ['ଷୋହଳ', 16],
    ['ସତର', 17],
    ['ଅଠର', 18],
    ['କୋଡ଼ିଏ', 20],
    // the same without the nukta dot
    ['କୋଡିଏ', 20],
    // 21..99 are one irregular word each
    ['ଏକୋଇଶି', 21],
    ['ପଚିଶି', 25],
    ['ତିରିଶି', 30],
    ['ଚାଳିଶି', 40],
    ['ପଚାଶ', 50],
    ['ଷାଠିଏ', 60],
    ['ସତୁରି', 70],
    ['ଅଶୀ', 80],
    ['ନବେ', 90],
    // hundreds
    ['ଶହେ', 100],
    ['ଶହ', 100],
    ['ଶହେ ପଚାଶ', 150],
    ['ଦୁଇଶହ', 200],
    ['ଦୁଇ ଶହ', 200],
    ['ତିନିଶହ', 300],
    ['ପାଞ୍ଚଶହ', 500],
    ['ପାଞ୍ଚ ଶହ', 500],
    ['ନଅଶହ', 900],
    ['ପାଞ୍ଚଶହ ପଚାଶ', 550],
    ['ଦୁଇଶହ ପଚିଶି', 225],
    // thousands and above
    ['ହଜାର', 1000],
    ['ହଜାରେ', 1000],
    ['ଦୁଇ ହଜାର', 2000],
    ['ପାଞ୍ଚ ହଜାର', 5000],
    ['ଦଶ ହଜାର', 10000],
    ['ହଜାର ପାଞ୍ଚଶହ', 1500],
    ['ଦୁଇ ହଜାର ପାଞ୍ଚଶହ', 2500],
    ['ଲକ୍ଷ', 100000],
    ['ଦୁଇ ଲକ୍ଷ', 200000],
    // halves
    ['ଦେଢ଼ ହଜାର', 1500],
    ['ଦେଢ ହଜାର', 1500],
    ['ଅଢ଼େଇ ହଜାର', 2500],
    ['ଦେଢ଼ ଲକ୍ଷ', 150000],
    ['ସାଢ଼େ ତିନି ହଜାର', 3500],
    // Odia digits
    ['୫୦୦', 500],
    ['୧୨୦୦', 1200],
  ];
  for (const [text, value] of cases) {
    it(`${text} = ${value}`, () => expect(parseAmount(text)).toBe(value));
  }

  it('two plain numbers in a row are two numbers, not one', () => {
    expect(parseNumberWords('ପାଞ୍ଚ ଛଅ')?.value).toBe(5);
    expect(parseNumberWords('ଦଶ ପାଞ୍ଚ')?.value).toBe(10);
  });
  it('a half with no thousand is not a whole rupee amount', () => {
    expect(parseAmount('ଦେଢ଼')).toBeNull();
  });
  it('the numbers I was not sure of are not guessed', () => {
    // 35, 46, 68, 71 and 99 are not in the table: the pack asks again instead of guessing
    expect(parseAmount('ପଞ୍ଚତିରିଶି')).toBeNull();
    expect(parseAmount('ଅନେଶହ')).toBeNull();
  });
  it('does not change the other languages', () => {
    expect(parseAmount('twenty five')).toBe(25);
    expect(parseAmount('पच्चीस')).toBe(25);
    expect(parseAmount('ಇಪ್ಪತ್ತು')).toBe(20);
  });
});

describe('Odia entries', () => {
  const cases: Array<[string, Partial<EntryFields>]> = [
    ['ଶହେ ସଞ୍ଚୟ ପାଞ୍ଚଶହ କିସ୍ତି', { savings: 100, instalment: 500 }],
    ['ସଞ୍ଚୟ ଶହେ କିସ୍ତି ପାଞ୍ଚଶହ', { savings: 100, instalment: 500 }],
    ['ଲକ୍ଷ୍ମୀ ଶହେ ସଞ୍ଚୟ ପାଞ୍ଚଶହ କିସ୍ତି', { savings: 100, instalment: 500 }],
    // speech-to-text often writes digits
    ['100 ସଞ୍ଚୟ 500 କିସ୍ତି', { savings: 100, instalment: 500 }],
    ['୧୦୦ ସଞ୍ଚୟ ୫୦୦ କିସ୍ତି', { savings: 100, instalment: 500 }],
    ['ସଞ୍ଚୟ 100 କିସ୍ତି 500', { savings: 100, instalment: 500 }],
    ['ସଞ୍ଚୟ 100 ଟଙ୍କା, କିସ୍ତି 500 ଟଙ୍କା', { savings: 100, instalment: 500 }],
    ['₹100 ସଞ୍ଚୟ', { savings: 100 }],
    ['ଶହେ ଟଙ୍କା ସଞ୍ଚୟ', { savings: 100 }],
    ['ସୁଧ ପଚିଶି', { interest: 25 }],
    ['ଆଜି ଲକ୍ଷ୍ମୀ ପଚାଶ ଜରିମାନା ଦେଇଛନ୍ତି', { fine: 50 }],
    ['ପଚାଶ ଟଙ୍କା ଫାଇନ୍', { fine: 50 }],
    ['ଦେଢ଼ ହଜାର କିସ୍ତି', { instalment: 1500 }],
    ['ଦୁଇ ହଜାର ସଞ୍ଚୟ', { savings: 2000 }],
    ['ଶହେ ସଞ୍ଚୟ ପଚାଶ ସୁଧ କୋଡ଼ିଏ ଜରିମାନା', { savings: 100, interest: 50, fine: 20 }],
    ['ଲକ୍ଷ୍ମୀ ଦିଦି ପାଞ୍ଚଶହ କିସ୍ତି ଦେଇଛନ୍ତି', { instalment: 500 }],
    ['ଇଏମଆଇ 500', { instalment: 500 }],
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

  it('ଅନୁପସ୍ଥିତ = absent', () => {
    const r = parse('ଆଜି ଲକ୍ଷ୍ମୀ ଅନୁପସ୍ଥିତ');
    expect(r.fields).toEqual({ absent: true });
    expect(r.memberId).toBe(LAKSHMI);
  });

  it('ଋଣ ଦରକାର is a loan request, ଋଣ alone is not', () => {
    expect(parse('ଲକ୍ଷ୍ମୀଙ୍କୁ ପାଞ୍ଚ ହଜାର ଋଣ ଦରକାର').fields).toEqual({ loanRequest: 5000 });
    expect(parse('ଲୋନ୍ ଦରକାର ପାଞ୍ଚ ହଜାର').fields).toEqual({ loanRequest: 5000 });
    expect(parse('ଲକ୍ଷ୍ମୀ ଦିଦି 5000 ଟଙ୍କା କରଜ ଚାହିଁ').fields).toEqual({ loanRequest: 5000 });
    expect(parse('ଋଣ 500').fields.loanRequest).toBeUndefined();
  });

  it('an amount with no category and no loan is savings', () => {
    expect(parse('ଶହେ').fields).toEqual({ savings: 100 });
  });

  it('junk gives no amount', () => {
    for (const text of ['ନମସ୍କାର ସମସ୍ତଙ୍କୁ', 'ଆଜି ବର୍ଷା ହେଉଛି', 'ସଞ୍ଚୟ', 'କିସ୍ତି ଦେଇଛନ୍ତି', 'ଲକ୍ଷ୍ମୀ ଦିଦି']) {
      const r = parse(text);
      expect(r.fields, text).toEqual({});
      expect(r.ambiguousAmount, text).toBeUndefined();
    }
  });
});

describe('Odia yes/no and commands', () => {
  for (const w of ['ହଁ', 'ଠିକ୍', 'ସଠିକ୍', 'ଓକେ', 'ହଁ ଠିକ୍']) {
    it(`${w} = confirm`, () => expect(parse(w).intent).toBe('confirm'));
  }
  for (const w of ['ନା', 'ନାହିଁ', 'ଭୁଲ']) {
    it(`${w} = reject`, () => expect(parse(w).intent).toBe('reject'));
  }
  it('ନା, କିସ୍ତି 400 corrects only the instalment', () => {
    const r = parse('ନା କିସ୍ତି ଚାରିଶହ');
    expect(r.intent).toBe('reject');
    expect(r.fields).toEqual({ instalment: 400 });
  });
  const cmds: Array<[string, string]> = [
    ['ପରବର୍ତ୍ତୀ', 'next'],
    ['ପରବର୍ତ୍ତୀ ସଦସ୍ୟା', 'next'],
    ['ପଛକୁ', 'back'],
    ['ମିଟିଂ ସରିଲା', 'end'],
    ['ସମାପ୍ତ', 'end'],
  ];
  for (const [t, c] of cmds) {
    it(`${t} = ${c}`, () => {
      const r = parse(t);
      expect(r.intent).toBe('command');
      expect(r.command).toBe(c);
    });
  }
});

describe('Odia names', () => {
  it('matches ଲକ୍ଷ୍ମୀ to her local-script name', () => {
    expect(judgeName('ଲକ୍ଷ୍ମୀ', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('matches the Devanagari and roman spellings too', () => {
    expect(judgeName('लक्ष्मी', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
    expect(judgeName('lakshmi', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('a case ending (ଙ୍କୁ, ଙ୍କ, ର) is NOT matched yet: known limit, it never matches the wrong member', () => {
    // The sound match shifts the token into Devanagari and the ending adds sounds, so the score falls under the
    // threshold. The entry falls back to the member on screen with an unknown_name warning, so it asks, not guesses.
    expect(judgeName('ଲକ୍ଷ୍ମୀଙ୍କୁ', R).status).toBe('none');
    const r = parse('ଲକ୍ଷ୍ମୀଙ୍କୁ ପାଞ୍ଚ ହଜାର ଋଣ ଦରକାର', 1);
    expect(r.memberId).toBe(1);
    expect(r.warnings.map((w) => w.code)).toContain('unknown_name');
  });
  it('an Odia-script name lands on a member who only has a Devanagari name', () => {
    const r = parse('ସୁନୀତା ଶହେ ସଞ୍ଚୟ');
    expect(r.memberId).toBe(SUNITA);
    expect(r.fields).toEqual({ savings: 100 });
  });
  it('a stranger is not matched', () => {
    expect(judgeName('ପାର୍ବତୀ', R).status).toBe('none');
  });
  it('an Odia name is romanised for the English spelling', () => {
    expect(romanizeName('ଲକ୍ଷ୍ମୀ ପଟ୍ଟନାୟକ')).toBeTruthy();
  });
});

describe('Odia home commands', () => {
  it('a new member said in Odia script is an Odia member', () => {
    const r = parseHomeCommand('ନୂଆ ସଦସ୍ୟା ପଦ୍ମା, ସଞ୍ଚୟ ଦୁଇ ହଜାର');
    expect(r).toMatchObject({ type: 'add_member', nameLocal: 'ପଦ୍ମା', lang: 'od', savings: 2000 });
  });
  it('start the meeting, passbook, questions', () => {
    expect(parseHomeCommand('ମିଟିଂ ଆରମ୍ଭକରନ୍ତୁ').type).toBe('start_meeting');
    expect(parseHomeCommand('ଲକ୍ଷ୍ମୀ ପାସବୁକ୍ ଦେଖାନ୍ତୁ', R)).toMatchObject({ type: 'open_passbook', memberId: LAKSHMI });
    expect(parseHomeCommand('ଲକ୍ଷ୍ମୀ ସଞ୍ଚୟ କେତେ', R)).toMatchObject({ type: 'ask_balance', memberId: LAKSHMI, what: 'savings' });
    expect(parseHomeCommand('ଆଜି କେତେ ଆଦାୟ', R).type).toBe('ask_today');
  });
});

describe('Odia loan vote', () => {
  it('approve and reject words', () => {
    expect(parseVote('ମଞ୍ଜୁର')).toBe('approve');
    expect(parseVote('ହଁ')).toBe('approve');
    expect(parseVote('ନାମଞ୍ଜୁର')).toBe('reject');
    expect(parseVote('ନା')).toBe('reject');
  });
  it('the question and the result are in Odia', () => {
    expect(voteQuestion(lakshmi, 5000).text).toBe('ଲକ୍ଷ୍ମୀ ଦିଦି 5,000 ଟଙ୍କା ଋଣ ମାଗିଛନ୍ତି. ମଞ୍ଜୁର କରିବେ କି?');
    expect(voteQuestion(lakshmi, 5000).speech).toContain('5000');
    expect(voteResult(lakshmi, 5000, 'approve').text).toContain('ମଞ୍ଜୁର ହେଲା');
    expect(voteResult(lakshmi, 5000, 'reject').text).toContain('5,000');
    expect(voteUnclear('od')).toContain('ମଞ୍ଜୁର');
  });
});

describe('Odia read-back', () => {
  const entry = (e: Partial<EntryFields>): EntryFields => ({ savings: 0, instalment: 0, interest: 0, fine: 0, loanRequest: 0, absent: false, ...e });
  it('speech tag, chip and picker', () => {
    expect(SPEECH_LANG.od).toBe('od-IN');
    expect(langChipLabel('od')).toBe('ଓଡ଼ିଆ');
    expect(LANG_OPTIONS.map((o) => o.code)).toContain('od');
  });
  it('has no v4 voice, so Bulbul v3 speaks', () => {
    expect(ttsPlan('od-IN', {})).toEqual([{ model: 'bulbul:v3', speaker: 'priya' }]);
  });
  it('savings and instalment with a loan left', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ savings: 100, instalment: 500 }), projected: { savings: 1300, loanLeft: 800 } });
    expect(rb.lang).toBe('od');
    expect(rb.text).toBe(
      'ଲକ୍ଷ୍ମୀ ଦିଦି, ଆଜି ଆପଣ 100 ଟଙ୍କା ସଞ୍ଚୟ ଏବଂ 500 ଟଙ୍କା କିସ୍ତି ଜମା କରିଛନ୍ତି. ଏବେ ଆପଣଙ୍କ ମୋଟ ସଞ୍ଚୟ 1,300 ଟଙ୍କା, ବାକି ଋଣ 800 ଟଙ୍କା. ଠିକ୍ ଅଛି କି?',
    );
    expect(rb.speech).toContain('1300');
  });
  it('no loan left', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ savings: 100 }), projected: { savings: 1300, loanLeft: 0 } });
    expect(rb.text).toContain('କୌଣସି ଋଣ ବାକି ନାହିଁ');
  });
  it('absent', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ absent: true }), projected: { savings: 1300, loanLeft: 0 } });
    expect(rb.text).toBe('ଲକ୍ଷ୍ମୀ ଦିଦି ଆଜି ଅନୁପସ୍ଥିତ. ଠିକ୍ ଅଛି କି?');
  });
  it('loan request and warnings are spoken in Odia', () => {
    const rb = buildReadback({
      member: lakshmi,
      entry: entry({ loanRequest: 5000 }),
      projected: { savings: 1200, loanLeft: 0 },
      warnings: [{ code: 'big_amount', params: { amount: 60000 } }],
    });
    expect(rb.text).toContain('5,000 ଟଙ୍କା ଋଣ ମାଗିଛନ୍ତି');
    expect(rb.text).toContain('60,000 ଟଙ୍କା ବଡ଼ ରାଶି');
    expect(warningText({ code: 'non_integer' }, 'od')).toBe('ରାଶି ସ୍ପଷ୍ଟ ଶୁଣାଗଲା ନାହିଁ.');
  });
  it('no Latin or Devanagari letters leak into an Odia sentence', () => {
    const rb = buildReadback({
      member: lakshmi,
      entry: entry({ savings: 100, instalment: 200, interest: 30, fine: 50 }),
      projected: { savings: 1300, loanLeft: 800 },
    });
    expect(rb.text.replace(/[0-9,]/g, '')).not.toMatch(/[A-Za-zऀ-ॿ]/);
  });
  it('an Odia member with only a Devanagari name is called in Odia script', () => {
    const m: RosterMember = { ...lakshmi, nameLocal: null, nameHi: 'सुनीता देवी' };
    expect(callName(m)).toBe('ସୁନୀତା ଦିଦି');
    expect(passbookSpeech(m)).toBe('ସୁନୀତା ଦିଦି, ଏବେ ଆପଣଙ୍କ ମୋଟ ସଞ୍ଚୟ 1200 ଟଙ୍କା, କୌଣସି ଋଣ ବାକି ନାହିଁ.');
  });
  it('balance answers are in Odia', () => {
    const data: AnswerData = { members: [{ ...lakshmi, loanLeft: 800 }], totalSavings: 0, loansOutstanding: 0, openMeeting: null, afterToday: null };
    expect(answerForMember(LAKSHMI, 'savings', data).speech).toBe('ଲକ୍ଷ୍ମୀ ଦିଦି, ଆପଣଙ୍କ ମୋଟ ସଞ୍ଚୟ 1200 ଟଙ୍କା.');
    expect(answerForMember(LAKSHMI, 'loan', data).speech).toBe('ଲକ୍ଷ୍ମୀ ଦିଦି, ଆପଣଙ୍କ ବାକି ଋଣ 800 ଟଙ୍କା.');
    expect(answerForMember(LAKSHMI, 'loan', data).lang).toBe('od');
  });
  it('recognition hints carry the Odia money words', () => {
    const h = sttHints([lakshmi], 'od');
    expect(h.slice(0, 3)).toEqual(['लक्ष्मी', 'Lakshmi', 'ଲକ୍ଷ୍ମୀ']);
    expect(h).toContain('ସଞ୍ଚୟ');
    expect(h).toContain('କିସ୍ତି');
  });
});
