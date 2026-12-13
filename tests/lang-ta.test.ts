/**
 * Tamil language pack (src/lib/lang/packs/ta.ts). Copied from tests/lang-te.test.ts. Everything here goes through the
 * shared parser and read-back, so it also proves the pack is wired in.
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

/** Demo roster plus a Tamil member, id 9. */
const LAKSHMI = 9;
const lakshmi: RosterMember = {
  id: LAKSHMI,
  rollNo: 9,
  nameHi: 'लक्ष्मी सुंदरम',
  nameEn: 'Lakshmi Sundaram',
  nameLocal: 'லட்சுமி சுந்தரம்',
  lang: 'ta',
  savings: 1200,
  loanLeft: 0,
  usualInstalment: 0,
};
const R: RosterMember[] = [...roster().filter((m) => !m.nameEn.startsWith('Lakshmi')), lakshmi];
const parse = (text: string, current = LAKSHMI) => parseUtterance(text, { roster: R, currentMemberId: current });

describe('Tamil number words', () => {
  const cases: Array<[string, number]> = [
    ['பூஜ்ஜியம்', 0],
    ['ஒன்று', 1],
    ['இரண்டு', 2],
    ['மூன்று', 3],
    ['நான்கு', 4],
    ['ஐந்து', 5],
    ['ஆறு', 6],
    ['ஏழு', 7],
    ['எட்டு', 8],
    ['ஒன்பது', 9],
    ['பத்து', 10],
    // 11..19 are irregular
    ['பதினொன்று', 11],
    ['பன்னிரண்டு', 12],
    ['பதிமூன்று', 13],
    ['பதினான்கு', 14],
    ['பதினைந்து', 15],
    ['பதினாறு', 16],
    ['பதினேழு', 17],
    ['பதினெட்டு', 18],
    ['பத்தொன்பது', 19],
    ['இருபது', 20],
    // 21..99 as one word, with sandhi
    ['இருபத்தொன்று', 21],
    ['இருபத்திரண்டு', 22],
    ['இருபத்துமூன்று', 23],
    ['இருபத்தைந்து', 25],
    ['இருபத்தாறு', 26],
    ['இருபத்தேழு', 27],
    ['இருபத்தெட்டு', 28],
    ['இருபத்தொன்பது', 29],
    ['முப்பத்தைந்து', 35],
    ['நாற்பத்திரண்டு', 42],
    ['ஐம்பது', 50],
    ['அறுபத்தாறு', 66],
    ['எழுபத்தொன்று', 71],
    ['எண்பத்தெட்டு', 88],
    ['தொண்ணூற்றொன்பது', 99],
    // the same as two words
    ['இருபது ஐந்து', 25],
    ['தொண்ணூறு ஒன்பது', 99],
    ['எழுபது ஏழு', 77],
    // hundreds
    ['நூறு', 100],
    ['ஒரு நூறு', 100],
    ['நூற்று ஐம்பது', 150],
    ['இருநூறு', 200],
    ['இரண்டு நூறு', 200],
    ['முந்நூறு', 300],
    ['முன்னூறு', 300],
    ['நானூறு', 400],
    ['ஐநூறு', 500],
    ['ஐந்நூறு', 500],
    ['ஐந்து நூறு', 500],
    ['அறுநூறு', 600],
    ['எழுநூறு', 700],
    ['எண்ணூறு', 800],
    ['தொள்ளாயிரம்', 900],
    ['ஐநூற்று இருபத்தைந்து', 525],
    ['இருநூற்று ஐம்பது', 250],
    // thousands and above
    ['ஆயிரம்', 1000],
    ['ஒரு ஆயிரம்', 1000],
    ['இரண்டு ஆயிரம்', 2000],
    ['ஐந்து ஆயிரம்', 5000],
    ['பத்து ஆயிரம்', 10000],
    ['ஆயிரத்து ஐநூறு', 1500],
    ['இரண்டு ஆயிரத்து ஐநூறு', 2500],
    ['லட்சம்', 100000],
    ['இரண்டு லட்சம்', 200000],
    ['கோடி', 10000000],
    // halves
    ['ஒன்றரை ஆயிரம்', 1500],
    ['இரண்டரை ஆயிரம்', 2500],
    ['ஒன்றரை லட்சம்', 150000],
    // colloquial
    ['ரெண்டு', 2],
    ['அஞ்சு', 5],
    ['அம்பது', 50],
    ['நாப்பது', 40],
    ['இருபத்தஞ்சு', 25],
    // Tamil digits
    ['௫௦௦', 500],
    ['௧௨௦௦', 1200],
  ];
  for (const [text, value] of cases) {
    it(`${text} = ${value}`, () => expect(parseAmount(text)).toBe(value));
  }

  it('two plain numbers in a row are two numbers, not one', () => {
    expect(parseNumberWords('ஐந்து ஆறு')?.value).toBe(5);
    expect(parseNumberWords('பத்து ஐந்து')?.value).toBe(10);
  });
  it('a half with no thousand is not a whole rupee amount', () => {
    expect(parseAmount('ஒன்றரை')).toBeNull();
  });
  it('the tens-then-unit rule did not change the other languages', () => {
    expect(parseAmount('twenty five')).toBe(25);
    expect(parseAmount('पच्चीस')).toBe(25);
    expect(parseNumberWords('बीस पाँच')?.value).toBe(20);
  });
});

describe('Tamil entries', () => {
  const cases: Array<[string, Partial<EntryFields>]> = [
    ['நூறு சேமிப்பு ஐநூறு தவணை', { savings: 100, instalment: 500 }],
    ['சேமிப்பு நூறு தவணை ஐநூறு', { savings: 100, instalment: 500 }],
    ['லட்சுமி நூறு சேமிப்பு ஐநூறு தவணை', { savings: 100, instalment: 500 }],
    // speech-to-text often writes digits
    ['100 சேமிப்பு 500 தவணை', { savings: 100, instalment: 500 }],
    ['௧௦௦ சேமிப்பு ௫௦௦ தவணை', { savings: 100, instalment: 500 }],
    ['சேமிப்பு 100 தவணை 500', { savings: 100, instalment: 500 }],
    ['சேமிப்பு 100 ரூபாய், தவணை 500 ரூபாய்', { savings: 100, instalment: 500 }],
    ['₹100 சேமிப்பு', { savings: 100 }],
    ['நூறு ரூபாய் சேமிப்பு', { savings: 100 }],
    ['வட்டி முப்பத்தைந்து', { interest: 35 }],
    ['இன்று லட்சுமி ஐம்பது அபராதம் கட்டினார்', { fine: 50 }],
    ['ஐம்பது ரூபாய் ஃபைன்', { fine: 50 }],
    ['ஒன்றரை ஆயிரம் தவணை', { instalment: 1500 }],
    ['இரண்டு ஆயிரம் சேமிப்பு', { savings: 2000 }],
    ['நூறு சேமிப்பு ஐம்பது வட்டி இருபது அபராதம்', { savings: 100, interest: 50, fine: 20 }],
    ['லட்சுமி அவர்கள் ஐநூறு தவணை கட்டினார்', { instalment: 500 }],
    ['கிஸ்தி ஐநூறு', { instalment: 500 }],
    ['இஎம்ஐ 500', { instalment: 500 }],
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

  it('வரவில்லை = did not come', () => {
    const r = parse('இன்று லட்சுமி வரவில்லை');
    expect(r.fields).toEqual({ absent: true });
    expect(r.memberId).toBe(LAKSHMI);
  });
  it('வரலை = absent', () => expect(parse('லட்சுமி வரலை').fields).toEqual({ absent: true }));

  it('கடன் வேண்டும் is a loan request, கடன் alone is not', () => {
    expect(parse('லட்சுமிக்கு ஐந்து ஆயிரம் கடன் வேண்டும்').fields).toEqual({ loanRequest: 5000 });
    expect(parse('லோன் வேண்டும் ஐந்து ஆயிரம்').fields).toEqual({ loanRequest: 5000 });
    expect(parse('லட்சுமிக்கு 5000 ரூபாய் கடன் வேண்டும்').fields).toEqual({ loanRequest: 5000 });
    expect(parse('கடன் 500').fields.loanRequest).toBeUndefined();
  });

  it('an amount with no category and no loan is savings', () => {
    expect(parse('நூறு').fields).toEqual({ savings: 100 });
  });

  it('junk gives no amount', () => {
    for (const text of ['வணக்கம் அனைவருக்கும்', 'இன்று மழை பெய்கிறது', 'சேமிப்பு', 'தவணை கட்டினார்', 'லட்சுமி அவர்கள்']) {
      const r = parse(text);
      expect(r.fields, text).toEqual({});
      expect(r.ambiguousAmount, text).toBeUndefined();
    }
  });
});

describe('Tamil yes/no and commands', () => {
  for (const w of ['ஆமாம்', 'சரி', 'ஓகே', 'ஆமாம் சரி']) {
    it(`${w} = confirm`, () => expect(parse(w).intent).toBe('confirm'));
  }
  for (const w of ['இல்லை', 'வேண்டாம்', 'தப்பு', 'சரி இல்லை']) {
    it(`${w} = reject`, () => expect(parse(w).intent).toBe('reject'));
  }
  it('இல்லை, தவணை 400 corrects only the instalment', () => {
    const r = parse('இல்லை தவணை நானூறு');
    expect(r.intent).toBe('reject');
    expect(r.fields).toEqual({ instalment: 400 });
  });
  const cmds: Array<[string, string]> = [
    ['அடுத்து', 'next'],
    ['அடுத்து உறுப்பினர்', 'next'],
    ['முந்தைய', 'back'],
    ['கூட்டம் முடிந்தது', 'end'],
    ['முடிந்தது', 'end'],
  ];
  for (const [t, c] of cmds) {
    it(`${t} = ${c}`, () => {
      const r = parse(t);
      expect(r.intent).toBe('command');
      expect(r.command).toBe(c);
    });
  }
});

describe('Tamil names', () => {
  it('matches her local-script name', () => {
    expect(judgeName('லட்சுமி', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('matches the Devanagari and roman spellings too', () => {
    expect(judgeName('लक्ष्मी', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
    expect(judgeName('lakshmi', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('a case ending still matches', () => {
    expect(judgeName('லட்சுமிக்கு', R)).toMatchObject({ status: 'matched', memberId: LAKSHMI });
  });
  it('a stranger is not matched', () => {
    expect(judgeName('பார்வதி', R).status).toBe('none');
  });
});

describe('Tamil home commands', () => {
  it('a new member said in Tamil script is a Tamil member', () => {
    const r = parseHomeCommand('புதிய உறுப்பினர் பத்மா, சேமிப்பு இரண்டு ஆயிரம்');
    expect(r).toMatchObject({ type: 'add_member', nameLocal: 'பத்மா', lang: 'ta', savings: 2000 });
  });
  it('start the meeting, passbook, questions', () => {
    expect(parseHomeCommand('கூட்டம் தொடங்கவும்').type).toBe('start_meeting');
    expect(parseHomeCommand('லட்சுமி பாஸ்புக் காட்டுங்கள்', R)).toMatchObject({ type: 'open_passbook', memberId: LAKSHMI });
    expect(parseHomeCommand('லட்சுமி சேமிப்பு எவ்வளவு', R)).toMatchObject({ type: 'ask_balance', memberId: LAKSHMI, what: 'savings' });
    expect(parseHomeCommand('இன்று எவ்வளவு வசூல்', R).type).toBe('ask_today');
    expect(parseHomeCommand('யார் என்ட்ரி பாக்கி', R).type).toBe('ask_pending');
  });
});

describe('Tamil loan vote', () => {
  it('approve and reject words', () => {
    expect(parseVote('அனுமதி')).toBe('approve');
    expect(parseVote('ஆமாம்')).toBe('approve');
    expect(parseVote('நிராகரி')).toBe('reject');
    expect(parseVote('வேண்டாம்')).toBe('reject');
    expect(parseVote('அனுமதி வேண்டாம்')).toBe('reject');
  });
  it('the question and the result are in Tamil', () => {
    expect(voteQuestion(lakshmi, 5000).text).toBe('லட்சுமி அவர்கள் 5,000 ரூபாய் கடன் கேட்டார்கள். அனுமதிக்கலாமா?');
    expect(voteQuestion(lakshmi, 5000).speech).toContain('5000');
    expect(voteResult(lakshmi, 5000, 'approve').text).toContain('அனுமதிக்கப்பட்டது');
    expect(voteResult(lakshmi, 5000, 'reject').text).toContain('5,000');
    expect(voteUnclear('ta')).toContain('அனுமதி');
  });
});

describe('Tamil read-back', () => {
  const entry = (e: Partial<EntryFields>): EntryFields => ({ savings: 0, instalment: 0, interest: 0, fine: 0, loanRequest: 0, absent: false, ...e });
  it('speech tag, chip and picker', () => {
    expect(SPEECH_LANG.ta).toBe('ta-IN');
    expect(langChipLabel('ta')).toBe('தமிழ்');
    expect(LANG_OPTIONS.map((o) => o.code)).toContain('ta');
  });
  it('speaks with Bulbul v3 (no female v4 Tamil voice)', () => {
    expect(ttsPlan('ta-IN', {}).map((c) => c.model)).not.toContain('bulbul:v4-flash');
    expect(ttsPlan('ta-IN', {}).at(-1)).toEqual({ model: 'bulbul:v3', speaker: 'priya' });
  });
  it('savings and instalment with a loan left', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ savings: 100, instalment: 500 }), projected: { savings: 1300, loanLeft: 800 } });
    expect(rb.lang).toBe('ta');
    expect(rb.text).toBe(
      'லட்சுமி அவர்கள், இன்று நீங்கள் 100 ரூபாய் சேமிப்பு மற்றும் 500 ரூபாய் தவணை செலுத்தினீர்கள். இப்போது உங்கள் மொத்த சேமிப்பு 1,300 ரூபாய், மீதமுள்ள கடன் 800 ரூபாய். சரிதானா?',
    );
    expect(rb.speech).toContain('1300');
  });
  it('no loan left', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ savings: 100 }), projected: { savings: 1300, loanLeft: 0 } });
    expect(rb.text).toContain('கடன் எதுவும் பாக்கி இல்லை');
  });
  it('absent', () => {
    const rb = buildReadback({ member: lakshmi, entry: entry({ absent: true }), projected: { savings: 1300, loanLeft: 0 } });
    expect(rb.text).toBe('லட்சுமி அவர்கள் இன்று வரவில்லை. சரிதானா?');
  });
  it('loan request and warnings are spoken in Tamil', () => {
    const rb = buildReadback({
      member: lakshmi,
      entry: entry({ loanRequest: 5000 }),
      projected: { savings: 1200, loanLeft: 0 },
      warnings: [{ code: 'big_amount', params: { amount: 60000 } }],
    });
    expect(rb.text).toContain('5,000 ரூபாய் கடன் கேட்டீர்கள்');
    expect(rb.text).toContain('60,000 ரூபாய் பெரிய தொகை');
    expect(warningText({ code: 'non_integer' }, 'ta')).toBe('தொகை தெளிவாகக் கேட்கவில்லை.');
  });
  it('no Latin or Devanagari letters leak into a Tamil sentence', () => {
    const rb = buildReadback({
      member: lakshmi,
      entry: entry({ savings: 100, instalment: 200, interest: 30, fine: 50 }),
      projected: { savings: 1300, loanLeft: 800 },
    });
    expect(rb.text.replace(/[0-9,]/g, '')).not.toMatch(/[A-Za-zऀ-ॿ]/);
  });
  it('a Tamil member with only a Devanagari name is called in Tamil script', () => {
    const m: RosterMember = { ...lakshmi, nameLocal: null, nameHi: 'सुनीता देवी' };
    // the shift maps स to ஸ (Grantha), which a Tamil speaker would write ச: harmless for the voice, noted in the report
    expect(callName(m)).toBe('ஸுநீதா அவர்கள்');
    expect(passbookSpeech(m)).toContain('ஸுநீதா அவர்கள்');
  });
  it('balance answers are in Tamil', () => {
    const data: AnswerData = { members: [{ ...lakshmi, loanLeft: 800 }], totalSavings: 0, loansOutstanding: 0, openMeeting: null, afterToday: null };
    expect(answerForMember(LAKSHMI, 'savings', data).speech).toBe('லட்சுமி அவர்கள், உங்கள் மொத்த சேமிப்பு 1200 ரூபாய்.');
    expect(answerForMember(LAKSHMI, 'loan', data).speech).toBe('லட்சுமி அவர்கள், உங்கள் மீதமுள்ள கடன் 800 ரூபாய்.');
    expect(answerForMember(LAKSHMI, 'loan', data).lang).toBe('ta');
  });
  it('recognition hints carry the Tamil money words', () => {
    const h = sttHints([lakshmi], 'ta');
    expect(h).toContain('சேமிப்பு');
    expect(h).toContain('தவணை');
  });
});

/** Demo-roster name matching: Tamil script does not mark voicing, so this is what works and what does not. */
describe('Tamil names against the Devanagari demo roster', () => {
  it('names with no voiced/unvoiced pair match', () => {
    expect(parse('சுனிதா நூறு சேமிப்பு').memberId).toBe(SUNITA);
  });
});
