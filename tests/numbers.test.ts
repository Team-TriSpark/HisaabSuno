import { describe, expect, it } from 'vitest';
import { HINDI_TABLE, findNumbers, parseAmount } from '@/lib/parse/numbers';
import { tokenize } from '@/lib/parse/normalize';

describe('Hindi 0-99 table', () => {
  it('has exactly 100 rows in order', () => {
    expect(HINDI_TABLE.map((r) => r[0])).toEqual(Array.from({ length: 100 }, (_, i) => i));
  });
  it('every Devanagari and roman spelling parses to its own value', () => {
    for (const [v, dev, rom] of HINDI_TABLE) {
      for (const w of `${dev} ${rom}`.split(/\s+/).filter(Boolean)) {
        // spellings that are deliberately NOT numbers: "no" (reject), "so" (filler), "sao", "sou"
        if (['नो', 'no', 'सो', 'sao', 'sou'].includes(w)) continue;
        const got = parseAmount(w);
        expect(got, `${w} should be ${v}`).toBe(v);
      }
    }
  });
});

describe('number phrases', () => {
  const cases: Array<[string, number]> = [
    ['500', 500],
    ['5,000', 5000],
    ['12,00,000', 1200000],
    ['₹ 2500', 2500],
    ['१२००', 1200],
    ['पांच सौ बीस', 520],
    ['पाँच सौ बीस', 520],
    ['paanch sau bees', 520],
    ['panch sau bis', 520],
    ['ढाई हज़ार', 2500],
    ['ढाई हजार', 2500],
    ['dhai hazaar', 2500],
    ['dhai hajar', 2500],
    ['साढ़े तीन सौ', 350],
    ['साढे तीन सौ', 350],
    ['saadhe teen sau', 350],
    ['पौने दो हज़ार', 1750],
    ['paune do hazaar', 1750],
    ['1 हज़ार 200', 1200],
    ['1 hazaar 200', 1200],
    ['डेढ़ सौ', 150],
    ['डेढ हज़ार', 1500],
    ['dedh sau', 150],
    ['dedh hazaar', 1500],
    ['सवा सौ', 125],
    ['sawa do sau', 225],
    ['saadhe paanch hazaar', 5500],
    ['ek hazaar paanch sau', 1500],
    ['do hazaar paanch sau bees', 2520],
    ['सौ', 100],
    ['sau', 100],
    ['हज़ार', 1000],
    ['do lakh', 200000],
    ['ek lakh pachas hazaar', 150000],
    ['ढाई लाख', 250000],
    ['5k', 5000],
    ['twenty five', 25],
    ['five hundred', 500],
    ['two thousand five hundred', 2500],
    ['one hundred fifty', 150],
    ['hundred', 100],
    ['ninety nine', 99],
    ['सात सौ पचास', 750],
    ['chhe sau', 600],
    ['तीस हज़ार', 30000],
  ];
  for (const [text, want] of cases) {
    it(`${text} -> ${want}`, () => expect(parseAmount(text)).toBe(want));
  }

  it('two plain numbers in a row are two numbers', () => {
    expect(findNumbers(tokenize('100 500')).map((s) => s.value)).toEqual([100, 500]);
    expect(findNumbers(tokenize('paanch hazaar do lakh')).map((s) => s.value)).toEqual([5000, 200000]);
  });
  it('a fraction with no multiplier is flagged as non-integer', () => {
    const s = findNumbers(tokenize('saadhe teen'));
    expect(s[0].value).toBe(3.5);
    expect(s[0].integer).toBe(false);
    expect(parseAmount('saadhe teen')).toBeNull();
  });
  it('words that are not numbers give null', () => {
    expect(parseAmount('kuch nahi')).toBeNull();
    expect(parseAmount('')).toBeNull();
  });
});
