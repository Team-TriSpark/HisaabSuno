import { describe, expect, it } from 'vitest';
import { mergeFields, parseUtterance } from '@/lib/parse/entry';
import { GEETA, KAMLA, MEENA, RANI, REKHA, SHABNAM, SUNAINA, SUNITA, roster } from './helpers';
import type { EntryFields } from '@/lib/types';

const R = roster();
const parse = (text: string, current = SUNITA, mode?: 'entry' | 'cash') =>
  parseUtterance(text, { roster: R, currentMemberId: current, mode });

type F = Partial<EntryFields>;

describe('entries: spec section 6 examples and word orders', () => {
  const cases: Array<[string, F]> = [
    ['सौ बचत पांच सौ किस्त', { savings: 100, instalment: 500 }],
    ['Sunita sau bachat paanch sau kisht', { savings: 100, instalment: 500 }],
    ['100 बचत 500 क़िस्त', { savings: 100, instalment: 500 }],
    ['100 बचत 500 किस्त', { savings: 100, instalment: 500 }],
    ['100 बचत 500 किश्त', { savings: 100, instalment: 500 }],
    ['सुनीता 100 बचत 500 क़िस्त', { savings: 100, instalment: 500 }],
    ['बचत सौ, ब्याज पैंतीस', { savings: 100, interest: 35 }],
    ['bachat 100 kisht 500', { savings: 100, instalment: 500 }],
    ['kisht 500 bachat 100', { savings: 100, instalment: 500 }],
    ['500 kisht 100 bachat', { savings: 100, instalment: 500 }],
    ['100 bachat 500 kist', { savings: 100, instalment: 500 }],
    ['100 rupaye bachat 500 rupaye kisht', { savings: 100, instalment: 500 }],
    ['१०० बचत ५०० किस्त', { savings: 100, instalment: 500 }],
    ['100 bachat 500 kisht 35 byaj 50 fine', { savings: 100, instalment: 500, interest: 35, fine: 50 }],
    ['saving 100 installment 500', { savings: 100, instalment: 500 }],
    ['Sunita one hundred savings five hundred installment', { savings: 100, instalment: 500 }],
    ['100 saving 500 EMI', { savings: 100, instalment: 500 }],
    ['सौ बचत पांच सौ ईएमआई', { savings: 100, instalment: 500 }],
    ['ढाई सौ किस्त', { instalment: 250 }],
    ['dedh sau bachat', { savings: 150 }],
    ['saadhe paanch sau kisht', { instalment: 550 }],
    ['paune do sau bachat', { savings: 175 }],
    ['ek hazaar do sau kisht', { instalment: 1200 }],
    ['1 हज़ार 200 किस्त', { instalment: 1200 }],
    ['पांच सौ बीस किस्त', { instalment: 520 }],
    ['interest 35', { interest: 35 }],
    ['सूद पैंतीस', { interest: 35 }],
    ['jurmana pachas', { fine: 50 }],
    ['50 जुर्माना', { fine: 50 }],
    ['100 bachat 5,000 kisht', { savings: 100, instalment: 5000 }],
  ];
  for (const [text, fields] of cases) {
    it(text, () => {
      const r = parse(text);
      expect(r.intent).toBe('entry');
      expect(r.fields).toEqual(fields);
      expect(r.memberId).toBe(SUNITA);
    });
  }
});

describe('names', () => {
  it('Kamla ne 50 fine diya -> Kamla, fine 50', () => {
    const r = parse('Kamla ne 50 fine diya');
    expect(r.memberId).toBe(KAMLA);
    expect(r.nameMatch.status).toBe('matched');
    expect(r.fields).toEqual({ fine: 50 });
  });
  it('कमला ने 50 फाइन दिया', () => {
    const r = parse('कमला ने 50 फाइन दिया');
    expect(r.memberId).toBe(KAMLA);
    expect(r.fields).toEqual({ fine: 50 });
  });
  it('naming the highlighted member is status current', () => {
    const r = parse('Sunita 100 bachat', SUNITA);
    expect(r.nameMatch.status).toBe('current');
  });
  it('Sunita vs Sunaina: exact names resolve without asking', () => {
    expect(parse('Sunita 100 bachat', SUNAINA).memberId).toBe(SUNITA);
    expect(parse('Sunaina 100 bachat', SUNITA).memberId).toBe(SUNAINA);
    expect(parse('सुनीता 100 बचत', SUNAINA).memberId).toBe(SUNITA);
    expect(parse('सुनैना 100 बचत', SUNITA).memberId).toBe(SUNAINA);
    expect(parse('Suneeta 100 bachat', SUNAINA).memberId).toBe(SUNITA);
  });
  it('Sunita vs Sunaina: a mumbled name asks "which one?"', () => {
    const r = parse('Sunena 100 bachat', REKHA);
    expect(r.nameMatch.status).toBe('ambiguous');
    expect([...(r.nameMatch.candidates ?? [])].sort()).toEqual([SUNITA, SUNAINA]);
    expect(r.memberId).toBeNull();
    expect(r.fields).toEqual({ savings: 100 });
  });
  it('Devanagari mumbled name is ambiguous too', () => {
    const r = parse('सुनिना 100 बचत', REKHA);
    expect(r.nameMatch.status).toBe('ambiguous');
    expect([...(r.nameMatch.candidates ?? [])].sort()).toEqual([SUNITA, SUNAINA]);
  });
  it('a name that is not in the roster is ignored with a warning', () => {
    const r = parse('Priya ne 100 bachat diya', RANI);
    expect(r.nameMatch.status).toBe('unknown');
    expect(r.memberId).toBe(RANI);
    expect(r.fields).toEqual({ savings: 100 });
    expect(r.warnings.map((w) => w.code)).toContain('unknown_name');
  });
  it('spelling variants of other names', () => {
    expect(parse('Rekha 100 bachat').memberId).toBe(REKHA);
    expect(parse('रेखा 100 बचत').memberId).toBe(REKHA);
    expect(parse('Meena 100 bachat').memberId).toBe(MEENA);
    expect(parse('मीना 100 बचत').memberId).toBe(MEENA);
    expect(parse('Geeta 100 bachat').memberId).toBe(GEETA);
    expect(parse('Gita 100 bachat').memberId).toBe(GEETA);
    expect(parse('Shabnam 100 bachat').memberId).toBe(SHABNAM);
    expect(parse('शबनम 100 बचत').memberId).toBe(SHABNAM);
  });
  it('several members in one phrase: only the highlighted member is used', () => {
    const a = parse('Sunita 100 bachat Kamla 200 bachat', SUNITA);
    expect(a.nameMatch.status).toBe('multiple');
    expect(a.fields).toEqual({ savings: 100 });
    expect(a.warnings.map((w) => w.code)).toContain('multiple_members');
    const b = parse('Sunita 100 bachat Kamla 200 bachat', KAMLA);
    expect(b.fields).toEqual({ savings: 200 });
    const c = parse('Sunita 100 bachat Kamla 200 bachat', RANI);
    expect(c.fields).toEqual({});
    expect(c.intent).toBe('unknown');
  });
});

describe('absent and loan request', () => {
  const absent = [
    'Rekha aaj nahi aayi',
    'Rekha nahi aayi',
    'रेखा आज नहीं आई',
    'रेखा नहीं आयी',
    'Rekha nahin aaye',
    'Rekha absent',
    'रेखा एब्सेंट',
    'रेखा अनुपस्थित',
    'रेखा गैरहाज़िर',
  ];
  for (const t of absent) {
    it(t, () => {
      const r = parse(t);
      expect(r.intent).toBe('entry');
      expect(r.memberId).toBe(REKHA);
      expect(r.fields).toEqual({ absent: true });
    });
  }
  it('absent without a name uses the highlighted member', () => {
    const r = parse('absent', RANI);
    expect(r.memberId).toBe(RANI);
    expect(r.fields).toEqual({ absent: true });
  });
  it('"nahi aayi" is absent, not a rejection', () => {
    expect(parse('aaj nahi aayi').intent).toBe('entry');
  });

  const loans = [
    'Shabnam ko 5000 loan chahiye',
    'शबनम को 5000 का लोन चाहिए',
    'Shabnam loan chahiye 5000',
    'Shabnam 5000 loan lena hai',
    'Shabnam ko paanch hazaar ka karz chahiye',
    'शबनम ऋण 5000 मांग',
    'Shabnam 5000 loan mangti hai',
  ];
  for (const t of loans) {
    it(t, () => {
      const r = parse(t);
      expect(r.memberId).toBe(SHABNAM);
      expect(r.fields).toEqual({ loanRequest: 5000 });
    });
  }
  it('loan request with no amount warns', () => {
    const r = parse('Shabnam ko loan chahiye');
    expect(r.warnings.map((w) => w.code)).toContain('loan_request_no_amount');
    expect(r.fields).toEqual({});
  });
});

describe('ambiguous amount', () => {
  it('"500 diye" for a member with a loan asks kisht or bachat', () => {
    const r = parse('500 diye', SUNITA);
    expect(r.intent).toBe('entry');
    expect(r.fields).toEqual({});
    expect(r.ambiguousAmount).toEqual({ amount: 500, options: ['instalment', 'savings'] });
  });
  it('"पांच सौ दिए" for a member with a loan asks too', () => {
    expect(parse('पांच सौ दिए', REKHA).ambiguousAmount?.amount).toBe(500);
  });
  it('"500 diye" for a member without a loan is savings', () => {
    const r = parse('500 diye', SUNAINA);
    expect(r.ambiguousAmount).toBeUndefined();
    expect(r.fields).toEqual({ savings: 500 });
  });
  it('a second amount with no keyword after savings asks for a member with a loan', () => {
    const r = parse('100 bachat 500', SUNITA);
    expect(r.fields).toEqual({ savings: 100 });
    expect(r.ambiguousAmount?.amount).toBe(500);
  });
  it('non-integer amount is refused, not rounded', () => {
    const r = parse('saadhe teen kisht');
    expect(r.fields).toEqual({});
    expect(r.warnings.map((w) => w.code)).toContain('non_integer');
    expect(r.intent).toBe('unknown');
  });
  it('same category twice keeps the last and warns', () => {
    const r = parse('100 bachat 200 bachat');
    expect(r.fields).toEqual({ savings: 200 });
    expect(r.warnings.map((w) => w.code)).toContain('duplicate_field');
  });
});

describe('confirmations', () => {
  const yes = ['हाँ', 'हां', 'हा', 'haan', 'Haan.', 'ha', 'सही', 'सही है', 'sahi', 'sahi hai', 'ठीक है', 'theek hai', 'thik hai', 'yes', 'ok', 'okay', 'जी', 'ji haan', 'हां जी', 'बिल्कुल सही'];
  for (const t of yes) {
    it(`confirm: ${t}`, () => expect(parse(t).intent).toBe('confirm'));
  }
});

describe('rejections and corrections', () => {
  it('"नहीं, किस्त 400"', () => {
    const r = parse('नहीं, किस्त 400');
    expect(r.intent).toBe('reject');
    expect(r.fields).toEqual({ instalment: 400 });
  });
  it('"nahi kisht 400"', () => {
    const r = parse('nahi kisht 400');
    expect(r.intent).toBe('reject');
    expect(r.fields).toEqual({ instalment: 400 });
  });
  it('"nahi, bachat 200 kisht 300"', () => {
    const r = parse('nahi, bachat 200 kisht 300');
    expect(r.intent).toBe('reject');
    expect(r.fields).toEqual({ savings: 200, instalment: 300 });
  });
  it('"galat hai kisht chaar sau"', () => {
    const r = parse('galat hai kisht chaar sau');
    expect(r.intent).toBe('reject');
    expect(r.fields).toEqual({ instalment: 400 });
  });
  it('plain "nahi" / "नहीं" / "galat" reject with no fields', () => {
    for (const t of ['nahi', 'नहीं', 'galat', 'no', 'नहीं नहीं']) {
      const r = parse(t);
      expect(r.intent, t).toBe('reject');
      expect(r.fields).toEqual({});
    }
  });
  it('mergeFields replaces only the spoken fields', () => {
    const base: F = { savings: 100, instalment: 500 };
    expect(mergeFields(base, { instalment: 400 })).toEqual({ savings: 100, instalment: 400 });
    expect(mergeFields(base, { fine: 50 })).toEqual({ savings: 100, instalment: 500, fine: 50 });
    expect(mergeFields(base, { absent: true })).toEqual({ absent: true });
    expect(mergeFields({ absent: true }, { savings: 100 })).toEqual({ savings: 100, absent: false });
  });
});

describe('commands', () => {
  const next = ['अगला', 'agla', 'next', 'Next member', 'अगली'];
  const back = ['पिछला', 'pichhla', 'back', 'pichla'];
  const end = ['मीटिंग खत्म', 'meeting khatam', 'end meeting', 'मीटिंग खत्म करो', 'meeting khatm', 'मीटिंग समाप्त'];
  for (const t of next) it(`next: ${t}`, () => expect(parse(t).command).toBe('next'));
  for (const t of back) it(`back: ${t}`, () => expect(parse(t).command).toBe('back'));
  for (const t of end) it(`end: ${t}`, () => expect(parse(t).command).toBe('end'));
  it('commands have intent command', () => expect(parse('agla').intent).toBe('command'));
});

describe('empty and unknown', () => {
  it('empty', () => {
    expect(parse('').intent).toBe('empty');
    expect(parse('   ').intent).toBe('empty');
    expect(parse('।').intent).toBe('empty');
  });
  it('unrecognised chatter', () => {
    expect(parse('kya haal hai').intent).toBe('unknown');
    expect(parse('आज मौसम अच्छा है').intent).toBe('unknown');
  });
});

describe('cash mode', () => {
  const cases: Array<[string, number | undefined]> = [
    ['do hazaar paanch sau', 2500],
    ['2,500', 2500],
    ['₹ 4,500', 4500],
    ['पांच सौ रुपये', 500],
    ['ढाई हज़ार', 2500],
    ['साढ़े तीन हज़ार', 3500],
    ['kuch nahi', undefined],
  ];
  for (const [t, want] of cases) {
    it(`${t} -> ${want}`, () => {
      const r = parse(t, SUNITA, 'cash');
      expect(r.cashAmount).toBe(want);
      expect(r.intent).toBe(want === undefined ? 'unknown' : 'cash');
    });
  }
});
