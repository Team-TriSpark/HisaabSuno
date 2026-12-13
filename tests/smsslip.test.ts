import { describe, expect, it } from 'vitest';
import { smsHref, smsLimit, smsSlip, type SlipMember } from '@/lib/smsslip';
import { callScript, dialDigit, findByRoll, inCallKey, NOT_FOUND_PARTS } from '@/lib/phonecall';
import { roster } from './helpers';
import type { Lang } from '@/lib/types';

const LANGS: Lang[] = ['hi', 'mr', 'bn', 'kn', 'en'];
const R = roster();
const base = (lang: Lang): SlipMember => ({ nameHi: 'सुनीता देवी', nameEn: 'Sunita Devi', nameLocal: 'গীতা মাহাতো', lang, savings: 2300, loanLeft: 3500 });

describe('smsSlip', () => {
  it.each(LANGS)('%s: normal slip has her figures, group, date and brand, within the limit', (lang) => {
    const t = smsSlip(base(lang), lang, { groupName: 'Jyoti Mahila Bachat Gat', deposit: 600, date: '2026-11-28' });
    expect(t).toContain('2,300');
    expect(t).toContain('3,500');
    expect(t).toContain('600');
    expect(t).toContain('28/11/26');
    expect(t).toContain('Jyoti Mahila Bachat Gat');
    expect(t).toContain('HisaabSuno');
    expect(t.length).toBeLessThanOrEqual(smsLimit(lang));
  });

  it.each(LANGS)('%s: huge amounts and a very long name and group stay within the limit', (lang) => {
    const m = { ...base(lang), nameHi: 'अत्यंतदीर्घनामधारिणी ' + 'क'.repeat(60), nameEn: 'Averyveryveryverylongfirstnameindeed Z', nameLocal: 'ক'.repeat(70), savings: 9999999999, loanLeft: 8888888888 };
    const t = smsSlip(m, lang, { groupName: 'ग'.repeat(80), deposit: 7777777, date: '2026-11-28' });
    expect(t.length).toBeLessThanOrEqual(smsLimit(lang));
    expect(t).toContain('HisaabSuno');

  });

  it('trims optional parts first: deposit, then date, then group', () => {
    const m = { ...base('hi'), savings: 99999999, loanLeft: 88888888 };
    const t = smsSlip(m, 'hi', { groupName: 'समूह ' + 'ग'.repeat(60), deposit: 5000000, date: '2026-11-28' });
    expect(t).not.toContain('50,00,000');
    expect(t).toContain('9,99,99,999');
    expect(t).toContain('8,88,88,888');
  });

  it('says no loan when none is left, and skips a zero deposit', () => {
    const t = smsSlip({ ...base('en'), loanLeft: 0 }, 'en', { deposit: 0 });
    expect(t).toContain('No loan');
    expect(t).not.toContain('Paid today');
    expect(t).toContain('Sunita ji');
  });

  it('uses the language of the member by default and her call name', () => {
    const hi = smsSlip(base('hi'));
    expect(hi).toContain('सुनीता जी');
    expect(hi).toContain('कुल बचत');
    const mr = smsSlip(base('mr'));
    expect(mr).toContain('सुनीता ताई');
  });

  it('every demo member fits', () => {
    for (const m of R) {
      const t = smsSlip(m, m.lang, { groupName: 'Demo Group', deposit: 600, date: '2026-11-28' });
      expect(t.length).toBeLessThanOrEqual(smsLimit(m.lang));
    }
  });
});

describe('smsHref', () => {
  it('has no recipient and encodes the body', () => {
    const text = 'Sunita ji: Total savings Rs 2,300 & loan\nHisaabSuno';
    const h = smsHref(text);
    expect(h.startsWith('sms:?body=')).toBe(true);
    expect(h).not.toMatch(/[ \n&,]/);
    expect(decodeURIComponent(h.slice('sms:?body='.length))).toBe(text);
  });
  it('round-trips Indic text', () => {
    const t = smsSlip(base('hi'));
    expect(decodeURIComponent(smsHref(t).slice(10))).toBe(t);
  });
});

describe('phone call logic', () => {
  it('dials up to 3 digits and ignores other keys', () => {
    expect(dialDigit('', '4')).toBe('4');
    expect(dialDigit('12', '3')).toBe('123');
    expect(dialDigit('123', '4')).toBe('123');
    expect(dialDigit('1', '*')).toBe('1');
  });
  it('finds a member by roll number', () => {
    expect(findByRoll(R, '3')?.id).toBe(3);
    expect(findByRoll(R, '03')?.id).toBe(3);
    expect(findByRoll(R, '99')).toBeUndefined();
    expect(findByRoll(R, '')).toBeUndefined();
    expect(findByRoll(R, '0')).toBeUndefined();
  });
  it('key 1 repeats and key 9 hangs up', () => {
    expect(inCallKey('1')).toBe('repeat');
    expect(inCallKey('9')).toBe('hangup');
    expect(inCallKey('5')).toBeNull();
  });
  it('speaks the balance in her own language', () => {
    const s = callScript(R, '4'); // Meena, Marathi
    expect(s.found).toBe(true);
    expect(s.parts.every((p) => p.lang === 'mr-IN')).toBe(true);
    expect(s.parts.map((p) => p.text).join(' ')).toContain('1,500');
    const bn = callScript(R, '8');
    expect(bn.parts[1].lang).toBe('bn-IN');
    const en = callScript([{ ...R[0], lang: 'en' }], '1');
    expect(en.parts[1].text).toContain('Sunita ji');
  });
  it('unknown roll number: spoken not found in Hindi then English', () => {
    const s = callScript(R, '77');
    expect(s.found).toBe(false);
    expect(s.parts).toEqual(NOT_FOUND_PARTS);
    expect(s.parts.map((p) => p.lang)).toEqual(['hi-IN', 'en-IN']);
  });
});
