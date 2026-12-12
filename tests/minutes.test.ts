import { describe, expect, it } from 'vitest';
import { buildMinutes, formatMinutesDate, minutesSpeech, type MinutesInput } from '@/lib/minutes';

const base: MinutesInput = {
  groupName: 'Jai Maa Durga SHG',
  date: '2026-12-12',
  members: [
    { name: 'सुनीता', present: true, savings: 100, instalment: 500, interest: 0, fine: 0 },
    { name: 'सुनैना', present: true, savings: 100, instalment: 0, interest: 0, fine: 0 },
    { name: 'रेखा', present: false, savings: 0, instalment: 0, interest: 0, fine: 0 },
    { name: 'कमला', present: true, savings: 100, instalment: 500, interest: 35, fine: 50 },
  ],
  totals: { savings: 300, instalment: 1000, interest: 35, fine: 50, disbursed: 5000 },
  loans: [
    { memberName: 'शबनम', amount: 5000, decision: 'approved' },
    { memberName: 'रानी', amount: 2000, decision: 'rejected' },
  ],
  cash: { expected: 1385, counted: 1385 },
};

describe('buildMinutes (Hindi)', () => {
  const m = buildMinutes(base, 'hi');
  it('is exact, line by line', () => {
    expect(m.lines).toEqual([
      'कार्यवाही: Jai Maa Durga SHG',
      'तारीख: 12 दिसंबर 2026',
      'उपस्थिति: 4 में से 3 सदस्य उपस्थित।',
      'अनुपस्थित: रेखा।',
      'जमा: बचत ₹300, किस्त ₹1,000, ब्याज ₹35, जुर्माना ₹50।',
      'कुल जमा: ₹1,385।',
      'जुर्माना: कमला ₹50।',
      'लोन: शबनम का ₹5,000 का लोन मंज़ूर; रानी का ₹2,000 का लोन नामंज़ूर।',
      'कुल लोन दिया गया: ₹5,000।',
      'नकद: अपेक्षित ₹1,385, गिनती में ₹1,385। हिसाब बराबर है।',
      'बैठक समाप्त हुई।',
      'अध्यक्ष के हस्ताक्षर: __________    सचिव के हस्ताक्षर: __________',
    ]);
  });
  it('text is the lines joined by newlines', () => expect(m.text).toBe(m.lines.join('\n')));
});

describe('buildMinutes (English)', () => {
  const m = buildMinutes(base, 'en');
  it('is exact, line by line', () => {
    expect(m.lines).toEqual([
      'Minutes: Jai Maa Durga SHG',
      'Date: 12 December 2026',
      'Attendance: 3 of 4 members present.',
      'Absent: रेखा.',
      'Collected: savings Rs 300, instalments Rs 1,000, interest Rs 35, fines Rs 50.',
      'Total collected: Rs 1,385.',
      'Fines: कमला Rs 50.',
      "Loans: शबनम's loan of Rs 5,000 approved; रानी's loan of Rs 2,000 rejected.",
      'Total loans given: Rs 5,000.',
      'Cash: expected Rs 1,385, counted Rs 1,385. The books match.',
      'The meeting ended.',
      'President signature: __________    Secretary signature: __________',
    ]);
  });
});

describe('minutes: the variations', () => {
  const tweak = (f: (i: MinutesInput) => void): MinutesInput => {
    const copy: MinutesInput = JSON.parse(JSON.stringify(base));
    f(copy);
    return copy;
  };
  it('cash short', () => {
    const m = buildMinutes(tweak((i) => (i.cash.counted = 1285)), 'hi');
    expect(m.text).toContain('गिनती में ₹1,285। ₹100 कम है।');
    expect(buildMinutes(tweak((i) => (i.cash.counted = 1285)), 'en').text).toContain('Rs 100 short.');
  });
  it('cash extra', () => {
    expect(buildMinutes(tweak((i) => (i.cash.counted = 1400)), 'hi').text).toContain('₹15 ज़्यादा है।');
    expect(buildMinutes(tweak((i) => (i.cash.counted = 1400)), 'en').text).toContain('Rs 15 extra.');
  });
  it('cash not counted', () => {
    expect(buildMinutes(tweak((i) => (i.cash.counted = null)), 'hi').text).toContain('नकद की गिनती नहीं हुई।');
    expect(buildMinutes(tweak((i) => (i.cash.counted = null)), 'en').text).toContain('The cash was not counted.');
  });
  it('everyone present', () => {
    const i = tweak((x) => x.members.forEach((m) => (m.present = true)));
    expect(buildMinutes(i, 'hi').text).toContain('सभी सदस्य उपस्थित थे।');
    expect(buildMinutes(i, 'en').text).toContain('All members were present.');
  });
  it('several absent: names joined with "and"', () => {
    const i = tweak((x) => (x.members[0].present = false));
    expect(buildMinutes(i, 'hi').text).toContain('अनुपस्थित: सुनीता और रेखा।');
    expect(buildMinutes(i, 'en').text).toContain('Absent: सुनीता and रेखा.');
    const j = tweak((x) => x.members.forEach((m) => (m.present = false)));
    expect(buildMinutes(j, 'en').text).toContain('Absent: सुनीता, सुनैना, रेखा and कमला.');
  });
  it('no loans', () => {
    const i = tweak((x) => {
      x.loans = [];
      x.totals.disbursed = 0;
    });
    expect(buildMinutes(i, 'hi').text).toContain('इस बैठक में कोई लोन अनुरोध नहीं आया।');
    expect(buildMinutes(i, 'hi').text).not.toContain('कुल लोन दिया गया');
    expect(buildMinutes(i, 'en').text).toContain('No loan requests in this meeting.');
  });
  it('a loan still pending', () => {
    const i = tweak((x) => {
      x.loans = [{ memberName: 'शबनम', amount: 5000, decision: 'pending' }];
      x.totals.disbursed = 0;
    });
    expect(buildMinutes(i, 'hi').text).toContain('तय होना बाकी');
    expect(buildMinutes(i, 'en').text).toContain('is still to be decided');
  });
  it('nothing collected', () => {
    const i = tweak((x) => {
      x.totals = { savings: 0, instalment: 0, interest: 0, fine: 0, disbursed: 0 };
      x.members.forEach((m) => Object.assign(m, { savings: 0, instalment: 0, interest: 0, fine: 0 }));
    });
    expect(buildMinutes(i, 'hi').text).toContain('आज कोई रकम जमा नहीं हुई।');
    expect(buildMinutes(i, 'en').text).toContain('Nothing was collected today.');
    expect(buildMinutes(i, 'en').text).not.toContain('Fines:');
  });
  it('zero parts are not printed', () => {
    const i = tweak((x) => {
      x.totals.interest = 0;
      x.totals.fine = 0;
    });
    const t = buildMinutes(i, 'hi').text;
    expect(t).toContain('जमा: बचत ₹300, किस्त ₹1,000।');
    expect(t).not.toContain('ब्याज ₹');
  });
  it('the total is the sum of the four parts, never a separate number', () => {
    const i = tweak((x) => (x.totals = { savings: 1, instalment: 2, interest: 3, fine: 4, disbursed: 0 }));
    expect(buildMinutes(i, 'en').text).toContain('Total collected: Rs 10.');
  });
  it('large amounts use Indian grouping', () => {
    const i = tweak((x) => (x.totals.savings = 1234567));
    expect(buildMinutes(i, 'hi').text).toContain('₹12,34,567');
  });
  it('an odd date is printed as given', () => {
    expect(formatMinutesDate('last Tuesday', 'hi')).toBe('last Tuesday');
    expect(formatMinutesDate('2026-13-01', 'en')).toBe('2026-13-01');
    expect(formatMinutesDate('2026-01-05T10:00:00Z', 'en')).toBe('5 January 2026');
    expect(formatMinutesDate('2026-01-05', 'hi')).toBe('5 जनवरी 2026');
  });
  it('empty member list does not crash', () => {
    const i = tweak((x) => (x.members = []));
    expect(buildMinutes(i, 'hi').text).toContain('उपस्थिति: 0 में से 0 सदस्य उपस्थित।');
  });
  it('is deterministic', () => {
    expect(buildMinutes(base, 'hi')).toEqual(buildMinutes(base, 'hi'));
  });
});

describe('minutesSpeech', () => {
  it('has no rupee sign, no commas in numbers and no signature line', () => {
    const t = minutesSpeech(base, 'hi');
    expect(t).not.toContain('₹');
    expect(t).not.toContain('हस्ताक्षर');
    expect(t).toContain('1385 रुपये');
    expect(t).not.toMatch(/\d,\d/);
  });
  it('English', () => {
    const t = minutesSpeech(base, 'en');
    expect(t).toContain('1385 rupees');
    expect(t).not.toContain('Rs ');
  });
});
