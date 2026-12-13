/**
 * Malayalam language pack (src/lib/lang/packs/ml.ts). Copied from tests/lang-te.test.ts. Everything here goes
 * through the shared parser and read-back, so it also proves the pack is wired in.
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

/** Demo roster plus a Malayalam member, id 9. Her Devanagari and roman names are what the other scripts match against. */
const LAKSHMI = 9;
const lakshmi: RosterMember = {
  id: LAKSHMI,
  rollNo: 9,
  nameHi: 'लक्ष्मी नायर',
  nameEn: 'Lakshmi Nair',
  nameLocal: 'ലക്ഷ്മി നായർ',
  lang: 'ml',
  savings: 1200,
  loanLeft: 0,
  usualInstalment: 0,
};
const R: RosterMember[] = [...roster().filter((m) => !m.nameEn.startsWith('Lakshmi')), lakshmi];
const parse = (text: string, current = LAKSHMI) => parseUtterance(text, { roster: R, currentMemberId: current });

describe('Malayalam number words', () => {
  const cases: Array<[string, number]> = [
    ['പൂജ്യം', 0],
    ['ഒന്ന്', 1],
    ['ഒന്നു', 1],
    ['രണ്ട്', 2],
    ['മൂന്ന്', 3],
    ['നാല്', 4],
    ['നാൽ', 4],
    ['അഞ്ച്', 5],
    ['ആറ്', 6],
    ['ഏഴ്', 7],
    ['എട്ട്', 8],
    ['ഒമ്പത്', 9],
    ['ഒൻപത്', 9],
    ['പത്ത്', 10],
    // 11..19 are irregular
    ['പതിനൊന്ന്', 11],
    ['പന്ത്രണ്ട്', 12],
    ['പതിമൂന്ന്', 13],
    ['പതിനാല്', 14],
    ['പതിനാൽ', 14],
    ['പതിനഞ്ച്', 15],
    ['പതിനാറ്', 16],
    ['പതിനേഴ്', 17],
    ['പതിനെട്ട്', 18],
    ['പത്തൊമ്പത്', 19],
    ['ഇരുപത്', 20],
    // 21..99: one joined word
    ['ഇരുപത്തിയൊന്ന്', 21],
    ['ഇരുപത്തൊന്ന്', 21],
    ['ഇരുപത്തിരണ്ട്', 22],
    ['ഇരുപത്തിയഞ്ച്', 25],
    ['ഇരുപത്തഞ്ച്', 25],
    ['മുപ്പത്തിയഞ്ച്', 35],
    ['നാല്പത്തിരണ്ട്', 42],
    ['അമ്പത്', 50],
    ['അറുപത്തിയാറ്', 66],
    ['എഴുപത്തിയൊന്ന്', 71],
    ['എൺപത്തിയെട്ട്', 88],
    ['തൊണ്ണൂറ്', 90],
    ['തൊണ്ണൂറ്റിയൊമ്പത്', 99],
    // hundreds
    ['നൂറ്', 100],
    ['നൂറു', 100],
    ['ഒരു നൂറ്', 100],
    ['നൂറ്റി അമ്പത്', 150],
    ['ഇരുനൂറ്', 200],
    ['ഇരുന്നൂറ്', 200],
    ['മുന്നൂറ്', 300],
    ['നാനൂറ്', 400],
    ['അഞ്ഞൂറ്', 500],
    ['അറുനൂറ്', 600],
    ['എഴുനൂറ്', 700],
    ['എണ്ണൂറ്', 800],
    ['തൊള്ളായിരം', 900],
    ['അഞ്ഞൂറ്റി അമ്പത്', 550],
    ['ഇരുനൂറ്റി ഇരുപത്തഞ്ച്', 225],
    ['അഞ്ഞൂറ്റി ഇരുപത്തിയഞ്ച്', 525],
    // thousands and above
    ['ആയിരം', 1000],
    ['ഒരു ആയിരം', 1000],
    ['രണ്ട് ആയിരം', 2000],
    ['അഞ്ച് ആയിരം', 5000],
    ['പത്ത് ആയിരം', 10000],
    ['ആയിരത്തി അഞ്ഞൂറ്', 1500],
    ['രണ്ട് ആയിരത്തി അഞ്ഞൂറ്', 2500],
    ['ലക്ഷം', 100000],
    ['രണ്ട് ലക്ഷം', 200000],
    ['കോടി', 10000000],
    // halves
    ['അര ആയിരം', 500],
    ['ഒന്നര ആയിരം', 1500],
    ['രണ്ടര ആയിരം', 2500],
    ['ഒന്നര ലക്ഷം', 150000],
    // Malayalam digits
    ['൫൦൦', 500],
    ['൧൨൦൦', 1200],
  ];
  for (const [text, value] of cases) {
    it(`${text} = ${value}`, () => expect(parseAmount(text)).toBe(value));
  }

  it('chillu letters and the consonant + virama spelling are the same word', () => {
    expect(parseAmount('എൺപത്')).toBe(80);
    expect(parseAmount('എണ്പത്')).toBe(80);
    expect(parseAmount('പതിനാൽ')).toBe(parseAmount('പതിനാല്'));
    expect(parseAmount('ഒൻപത്')).toBe(parseAmount('ഒമ്പത്'));
  });
  it('two plain numbers in a row are two numbers, not one', () => {
    expect(parseNumberWords('അഞ്ച് ആറ്')?.value).toBe(5);
    expect(parseNumberWords('പത്ത് അഞ്ച്')?.value).toBe(10);
  });
  it('a half with no thousand is not a whole rupee amount', () => {
    expect(parseAmount('ഒന്നര')).toBeNull();
  });
  it('did not change the other languages', () => {
    expect(parseAmount('twenty five')).toBe(25);
    expect(parseAmount('पच्चीस')).toBe(25);
  });
});

describe('Malayalam entries', () => {
  const cases: Array<[string, Partial<EntryFields>]> = [
    ['നൂറ് സമ്പാദ്യം അഞ്ഞൂറ് തവണ', { savings: 100, instalment: 500 }],
    ['സമ്പാദ്യം നൂറ് തവണ അഞ്ഞൂറ്', { savings: 100, instalment: 500 }],
    ['ലക്ഷ്മി നൂറ് സമ്പാദ്യം അഞ്ഞൂറ് തവണ', { savings: 100, instalment: 500 }],
    ['നൂറ് സമ്പാദ്യവും അഞ്ഞൂറ് തവണയും', { savings: 100, instalment: 500 }],
    // speech-to-text often writes digits
    ['100 സമ്പാദ്യം 500 തവണ', { savings: 100, instalment: 500 }],
    ['൧൦൦ സമ്പാദ്യം ൫൦൦ തവണ', { savings: 100, instalment: 500 }],
    ['സമ്പാദ്യം 100 തവണ 500', { savings: 100, instalment: 500 }],
    ['സമ്പാദ്യം 100 രൂപ, തവണ 500 രൂപ', { savings: 100, instalment: 500 }],
    ['₹100 സമ്പാദ്യം', { savings: 100 }],
    ['നൂറ് രൂപ സമ്പാദ്യം', { savings: 100 }],
    ['ലഘുസമ്പാദ്യം 100', { savings: 100 }],
    ['നിക്ഷേപം 200', { savings: 200 }],
    ['പലിശ മുപ്പത്തിയഞ്ച്', { interest: 35 }],
    ['ഇന്ന് ലക്ഷ്മി അമ്പത് പിഴ അടച്ചു', { fine: 50 }],
    ['അമ്പത് രൂപ ഫൈൻ', { fine: 50 }],
    ['ഒന്നര ആയിരം തവണ', { instalment: 1500 }],
    ['രണ്ട് ആയിരം സമ്പാദ്യം', { savings: 2000 }],
    ['നൂറ് സമ്പാദ്യം അമ്പത് പലിശ ഇരുപത് പിഴ', { savings: 100, interest: 50, fine: 20 }],
    ['ലക്ഷ്മി ചേച്ചി അഞ്ഞൂറ് തവണ അടച്ചു', { instalment: 500 }],
    ['ഗഡു അഞ്ഞൂറ്', { instalment: 500 }],
    ['ഇഎംഐ 500', { instalment: 500 }],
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

  it('വന്നില്ല = did not come', () => {
    const r = parse('ഇന്ന് ലക്ഷ്മി വന്നില്ല');
    expect(r.fields).toEqual({ absent: true });
    expect(r.memberId).toBe(LAKSHMI);
  });
  it('ഹാജരില്ല = absent', () => expect(parse('ലക്ഷ്മി ഹാജരില്ല').fields).toEqual({ absent: true }));

  it('വായ്പ വേണം is a loan request, വായ്പ alone is not', () => {
    expect(parse('ലക്ഷ്മിക്ക് അഞ്ച് ആയിരം വായ്പ വേണം').fields).toEqual({ loanRequest: 5000 });
    expect(parse('ലോൺ വേണം അഞ്ച് ആയിരം').fields).toEqual({ loanRequest: 5000 });
    expect(parse('വായ്പ 500').fields.loanRequest).toBeUndefined();
  });

  it('an amount with no category and no loan is savings', () => {
    expect(parse('നൂറ്').fields).toEqual({ savings: 100 });
  });

  it('junk gives no amount', () => {
    for (const text of ['നമസ്കാരം എല്ലാവർക്കും', 'ഇന്ന് മഴ പെയ്യുന്നു', 'സമ്പാദ്യം', 'തവണ അടച്ചു', 'ലക്ഷ്മി ചേച്ചി']) {
      const r = parse(text);
      expect(r.fields, text).toEqual({});
      expect(r.ambiguousAmount, text).toBeUndefined();
    }
  });
  it('a number word inside a longer word is not a number', () => {
    // "നൂറ്റാണ്ട്" (century) starts with നൂറ്; whole tokens only
    expect(parse('നൂറ്റാണ്ട്').fields).toEqual({});
  });
});

describe('Malayalam yes/no and commands', () => {
  for (const w of ['അതെ', 'ശരി', 'ഓക്കെ', 'അതെ ശരി']) {
    it(`${w} = confirm`, () => expect(parse(w).intent).toBe('confirm'));
  }
  for (const w of ['ഇല്ല', 'വേണ്ട', 'തെറ്റ്', 'ശരിയല്ല']) {
    it(`${w} = reject`, () => expect(parse(w).intent).toBe('reject'));
  }
  it('ഇല്ല, തവണ 400 corrects only the instalment', () => {
    const r = parse('ഇല്ല തവണ നാനൂറ്');
    expect(r.intent).toBe('reject');
    expect(r.fields).toEqual({ instalment: 400 });
  });
  const cmds: Array<[string, string]> = [
    ['അടുത്ത', 'next'],
    ['അടുത്ത അംഗം', 'next'],
    ['പിന്നോട്ട്', 'back'],
    ['മുമ്പത്തെ', 'back'],
    ['മീറ്റിംഗ് അവസാനിച്ചു', 'end'],
    ['തീർന്നു', 'end'],
  ];
  for (const [t, c] of cmds) {
    it(`${t} = ${c}`, () => {
      const r = parse(t);
      expect(r.intent).toBe('command');
      expect(r.command).toBe(c);
    });
  }
});

describe('Malayalam names', () => {
  it('matches ലക്ഷ്മി to her local-script name', () => {
    expect(judgeName('ലക്ഷ്മി', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('matches the Devanagari and roman spellings too', () => {
    expect(judgeName('लक्ष्मी', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
    expect(judgeName('lakshmi', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('a Malayalam-script name lands on a member who only has a Devanagari name', () => {
    const r = parse('സുനിത നൂറ് സമ്പാദ്യം');
    expect(r.memberId).toBe(SUNITA);
    expect(r.fields).toEqual({ savings: 100 });
  });
  it('a stranger is not matched', () => {
    expect(judgeName('പാർവതി', R).status).toBe('none');
  });
});

describe('Malayalam home commands', () => {
  it('a new member said in Malayalam script is a Malayalam member', () => {
    const r = parseHomeCommand('പുതിയ അംഗം പത്മ, സമ്പാദ്യം രണ്ട് ആയിരം');
    expect(r).toMatchObject({ type: 'add_member', nameLocal: 'പത്മ', lang: 'ml', savings: 2000 });
  });
  it('start the meeting, passbook, questions', () => {
    expect(parseHomeCommand('മീറ്റിംഗ് തുടങ്ങുക').type).toBe('start_meeting');
    expect(parseHomeCommand('ലക്ഷ്മി പാസ്ബുക്ക് കാണിക്കൂ', R)).toMatchObject({ type: 'open_passbook', memberId: LAKSHMI });
    expect(parseHomeCommand('ലക്ഷ്മി സമ്പാദ്യം എത്ര', R)).toMatchObject({ type: 'ask_balance', memberId: LAKSHMI, what: 'savings' });
  });
});

describe('Malayalam loan vote', () => {
  it('approve and reject words', () => {
    expect(parseVote('അനുവദിച്ചു')).toBe('approve');
    expect(parseVote('അതെ')).toBe('approve');
    expect(parseVote('നിരസിച്ചു')).toBe('reject');
    expect(parseVote('വേണ്ട')).toBe('reject');
    expect(parseVote('അതെ ഇല്ല')).toBeNull();
  });
  it('the question and the result are in Malayalam', () => {
    expect(voteQuestion(lakshmi, 5000).text).toBe('ലക്ഷ്മി ചേച്ചി 5,000 രൂപ വായ്പ ചോദിച്ചു. അനുവദിക്കട്ടെ?');
    expect(voteQuestion(lakshmi, 5000).speech).toContain('5000');
    expect(voteResult(lakshmi, 5000, 'approve').text).toContain('അനുവദിച്ചു');
    expect(voteResult(lakshmi, 5000, 'reject').text).toContain('5,000');
    expect(voteUnclear('ml')).toContain('അനുവദിച്ചു');
  });
});

describe('Malayalam read-back', () => {
  const entry = (e: Partial<EntryFields>): EntryFields => ({ savings: 0, instalment: 0, interest: 0, fine: 0, loanRequest: 0, absent: false, ...e });
  it('speech tag, chip and picker', () => {
    expect(SPEECH_LANG.ml).toBe('ml-IN');
    expect(langChipLabel('ml')).toBe('മലയാളം');
    expect(LANG_OPTIONS.map((o) => o.code)).toContain('ml');
  });
  it('has no v4 voice, so Bulbul v3 speaks', () => {
    expect(ttsPlan('ml-IN', {})).toEqual([{ model: 'bulbul:v3', speaker: 'priya' }]);
  });
  it('savings and instalment with a loan left', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ savings: 100, instalment: 500 }), projected: { savings: 1300, loanLeft: 800 } });
    expect(rb.lang).toBe('ml');
    expect(rb.text).toBe(
      'ലക്ഷ്മി ചേച്ചി, ഇന്ന് 100 രൂപ സമ്പാദ്യം കൂടാതെ 500 രൂപ തവണ അടച്ചു. ഇപ്പോൾ നിങ്ങളുടെ ആകെ സമ്പാദ്യം 1,300 രൂപ, ബാക്കി വായ്പ 800 രൂപ. ശരിയാണോ?',
    );
    expect(rb.speech).toContain('1300');
  });
  it('no loan left', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ savings: 100 }), projected: { savings: 1300, loanLeft: 0 } });
    expect(rb.text).toContain('വായ്പ ബാക്കിയില്ല');
  });
  it('absent', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ absent: true }), projected: { savings: 1300, loanLeft: 0 } });
    expect(rb.text).toBe('ലക്ഷ്മി ചേച്ചി ഇന്ന് വന്നില്ല. ശരിയാണോ?');
  });
  it('loan request and warnings are spoken in Malayalam', () => {
    const rb = buildReadback({
      member: lakshmi,
      entry: entry({ loanRequest: 5000 }),
      projected: { savings: 1200, loanLeft: 0 },
      warnings: [{ code: 'big_amount', params: { amount: 60000 } }],
    });
    expect(rb.text).toContain('5,000 രൂപ വായ്പ ചോദിച്ചു');
    expect(rb.text).toContain('60,000 രൂപ വലിയ തുകയാണ്');
    expect(warningText({ code: 'non_integer' }, 'ml')).toBe('തുക വ്യക്തമായി കേട്ടില്ല.');
  });
  it('no Latin or Devanagari letters leak into a Malayalam sentence', () => {
    const rb = buildReadback({
      member: lakshmi,
      entry: entry({ savings: 100, instalment: 200, interest: 30, fine: 50 }),
      projected: { savings: 1300, loanLeft: 800 },
    });
    expect(rb.text.replace(/[0-9,]/g, '')).not.toMatch(/[A-Za-zऀ-ॿ]/);
  });
  it('a Malayalam member with only a Devanagari name is called in Malayalam script', () => {
    const m: RosterMember = { ...lakshmi, nameLocal: null, nameHi: 'सुनीता देवी' };
    expect(callName(m)).toBe('സുനീതാ ചേച്ചി');
    expect(passbookSpeech(m)).toBe('സുനീതാ ചേച്ചി, ഇപ്പോൾ നിങ്ങളുടെ ആകെ സമ്പാദ്യം 1200 രൂപ, വായ്പ ബാക്കിയില്ല.');
  });
  it('balance answers are in Malayalam', () => {
    const data: AnswerData = { members: [{ ...lakshmi, loanLeft: 800 }], totalSavings: 0, loansOutstanding: 0, openMeeting: null, afterToday: null };
    expect(answerForMember(LAKSHMI, 'savings', data).speech).toBe('ലക്ഷ്മി ചേച്ചി, നിങ്ങളുടെ ആകെ സമ്പാദ്യം 1200 രൂപയാണ്.');
    expect(answerForMember(LAKSHMI, 'loan', data).speech).toBe('ലക്ഷ്മി ചേച്ചി, നിങ്ങളുടെ ബാക്കി വായ്പ 800 രൂപയാണ്.');
    expect(answerForMember(LAKSHMI, 'loan', data).lang).toBe('ml');
  });
  it('recognition hints carry the Malayalam money words', () => {
    const h = sttHints([lakshmi], 'ml');
    expect(h.slice(0, 3)).toEqual(['लक्ष्मी', 'Lakshmi', 'ലക്ഷ്മി']);
    expect(h).toContain('സമ്പാദ്യം');
    expect(h).toContain('തവണ');
  });
});
