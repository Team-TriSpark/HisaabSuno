import { describe, expect, it } from 'vitest';
import {
  buildReadback,
  cashDifferenceText,
  cashDifferenceTextEn,
  formatIndian,
  passbookSpeech,
  summarySpeech,
  warningText,
  warningTextEn,
} from '@/lib/readback';
import { cashCheck, completeFields, entryWarnings, projectBalances } from '@/lib/ledger';
import { roster } from './helpers';

const R = roster();
const [sunita, , rekha, meena, , , , geeta] = R;

function rb(member: typeof sunita, f: Parameters<typeof completeFields>[0], withWarnings = false) {
  const entry = completeFields(f);
  return buildReadback({
    member,
    entry,
    projected: projectBalances(member, entry),
    warnings: withWarnings ? entryWarnings(member, entry, { group: { weeklySaving: 100 } }) : [],
  });
}

describe('formatIndian', () => {
  it('groups the Indian way', () => {
    expect(formatIndian(0)).toBe('0');
    expect(formatIndian(999)).toBe('999');
    expect(formatIndian(1000)).toBe('1,000');
    expect(formatIndian(2400)).toBe('2,400');
    expect(formatIndian(100000)).toBe('1,00,000');
    expect(formatIndian(1234567)).toBe('12,34,567');
    expect(formatIndian(50000)).toBe('50,000');
    expect(formatIndian(-1500)).toBe('-1,500');
  });
});

describe('Hindi read-back', () => {
  it('matches the spec example exactly', () => {
    expect(rb(sunita, { savings: 100, instalment: 500 }).text).toBe(
      'सुनीता जी, आज आपने 100 रुपये बचत और 500 रुपये किस्त जमा की। अब आपकी कुल बचत 2,400 रुपये और बाकी लोन 3,000 रुपये है। सही है?',
    );
  });
  it('speech text has no digit grouping', () => {
    expect(rb(sunita, { savings: 100, instalment: 500 }).speech).toContain('कुल बचत 2400 रुपये और बाकी लोन 3000 रुपये');
  });
  it('absent', () => {
    expect(rb(rekha, { absent: true }).text).toBe('रेखा जी आज अनुपस्थित हैं। सही है?');
  });
  it('only the non-zero parts are spoken', () => {
    const t = rb(sunita, { savings: 100, instalment: 500 }).text;
    expect(t).not.toContain('जुर्माना');
    expect(t).not.toContain('ब्याज');
    expect(t).not.toMatch(/(^|s)0 रुपये/);
  });
  it('three or more parts are joined with commas and "और"', () => {
    const t = rb(sunita, { savings: 100, instalment: 500, interest: 35 }).text;
    expect(t).toContain('100 रुपये बचत, 500 रुपये किस्त और 35 रुपये ब्याज जमा की');
  });
  it('a single part has no "और"', () => {
    const t = rb(R[4], { fine: 50 }).text;
    expect(t).toContain('50 रुपये जुर्माना जमा की');
    expect(t).not.toMatch(/जुर्माना और/);
  });
  it('no loan left is said plainly', () => {
    const t = rb(sunita, { savings: 100, instalment: 3500 }).text;
    expect(t).toContain('कुल बचत 2,400 रुपये है और कोई लोन बाकी नहीं है');
  });
  it('loan request only', () => {
    const t = rb(R[6], { loanRequest: 5000 }).text;
    expect(t).toBe('शबनम जी, आपने 5,000 रुपये के लोन की मांग की। सही है?');
  });
  it('loan request together with a deposit', () => {
    const t = rb(R[6], { savings: 100, instalment: 500, loanRequest: 5000 }).text;
    expect(t).toContain('जमा की। आपने 5,000 रुपये के लोन की मांग की।');
    expect(t).toContain('अब आपकी कुल बचत');
  });
  it('warnings are spoken before the question', () => {
    const t = rb(sunita, { savings: 100, instalment: 400 }, true).text;
    expect(t).toMatch(/आम तौर पर किस्त 500 रुपये होती है। सही है\?$/);
  });
  it('big amount warning says the amount with grouping on screen', () => {
    const t = rb(R[1], { savings: 100, loanRequest: 60000 }, true).text;
    expect(t).toContain('60,000 रुपये बड़ी रकम है');
  });
  it('an all-zero entry says nothing was deposited', () => {
    expect(rb(sunita, {}).text).toContain('आज आपने कुछ जमा नहीं किया');
  });
});

describe('Marathi read-back', () => {
  it('deposit and balances', () => {
    expect(rb(meena, { savings: 100 }).text).toBe(
      'मीना ताई, आज तुम्ही 100 रुपये बचत जमा केले. आता तुमची एकूण बचत 1,600 रुपये आहे आणि कोणतेही कर्ज उरलेले नाही. बरोबर आहे का?',
    );
  });
  it('absent', () => {
    expect(rb(meena, { absent: true }).text).toBe('मीना ताई आज गैरहजर आहेत. बरोबर आहे का?');
  });
  it('uses the Marathi word for instalment', () => {
    expect(rb({ ...meena, loanLeft: 1000 }, { savings: 100, instalment: 200 }).text).toContain('200 रुपये हप्ता');
  });
  it('language code for the speech engine', () => {
    expect(rb(meena, { savings: 100 }).lang).toBe('mr');
  });
});

describe('Bengali read-back', () => {
  it('deposit and balances', () => {
    expect(rb({ ...geeta, loanLeft: 1000 }, { savings: 100, instalment: 200 }).text).toBe(
      'গীতা দি, আজ আপনি 100 টাকা সঞ্চয় এবং 200 টাকা কিস্তি জমা দিয়েছেন। এখন আপনার মোট সঞ্চয় 1,300 টাকা এবং বাকি ঋণ 800 টাকা। ঠিক আছে?',
    );
  });
  it('absent', () => {
    expect(rb(geeta, { absent: true }).text).toBe('গীতা দি আজ অনুপস্থিত। ঠিক আছে?');
  });
  it('language code', () => expect(rb(geeta, { savings: 100 }).lang).toBe('bn'));
});

describe('warning texts', () => {
  it('Hindi and English exist for every code', () => {
    const codes = [
      'instalment_differs', 'instalment_exceeds_loan', 'savings_differs', 'instalment_no_loan', 'already_entered',
      'big_amount', 'unknown_name', 'multiple_members', 'non_integer', 'duplicate_field', 'loan_request_no_amount', 'extra_amount',
    ] as const;
    for (const code of codes) {
      const w = { code, params: { usual: 500, loanLeft: 100, weekly: 100, amount: 60000, heard: 'x', field: 'fine' } };
      expect(warningText(w)).not.toBe(code);
      expect(warningTextEn(w).length).toBeGreaterThan(5);
    }
  });
});

describe('cash and summary speech', () => {
  it('short / extra / equal', () => {
    expect(cashDifferenceText(cashCheck(1500, 1400))).toBe('₹100 कम है');
    expect(cashDifferenceText(cashCheck(1500, 1600))).toBe('₹100 ज़्यादा है');
    expect(cashDifferenceText(cashCheck(1500, 1500))).toBe('हिसाब बराबर है');
    expect(cashDifferenceTextEn(cashCheck(1500, 1400))).toBe('₹100 short');
    expect(cashDifferenceTextEn(cashCheck(1500, 1500))).toBe('Cash matches');
  });
  it('summary speech lists non-zero totals and asks for cash', () => {
    const s = summarySpeech({ savings: 400, instalment: 1000, interest: 0, fine: 50 }, 1450);
    expect(s).toContain('बचत 400 रुपये, किस्त 1000 रुपये और जुर्माना 50 रुपये');
    expect(s).not.toContain('ब्याज');
    expect(s).toContain('हाथ में कितना कैश है?');
  });
  it('passbook speech', () => {
    expect(passbookSpeech(sunita)).toBe('सुनीता जी, अब आपकी कुल बचत 2300 रुपये और बाकी लोन 3500 रुपये है।');
  });
});
