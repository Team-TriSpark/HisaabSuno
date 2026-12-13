import { describe, expect, it } from 'vitest';
import { callScript } from '../src/lib/phonecall';
import { smsSlip } from '../src/lib/smsslip';
import { receiptLang, receiptSpeech } from '../src/lib/receipt';
import { REGISTERED_LANGS, isCoreLang } from '../src/lib/lang/registry';

// The phone line, SMS slip and receipt were written for the five core languages. A member whose language
// comes from a pack (te, ta, ...) must still get a whole message, with English words where no reviewed ones exist.
const packLangs = REGISTERED_LANGS.filter((l) => !isCoreLang(l));

describe('pack languages on phone, SMS and receipt', () => {
  it('has pack languages to test', () => expect(packLangs.length).toBeGreaterThan(0));

  for (const lang of packLangs) {
    const member = { rollNo: 3, nameHi: 'रेखा', nameEn: 'Rekha', nameLocal: null, lang, savings: 1200, loanLeft: 0 };

    it(`${lang}: call script greets in English, never undefined`, () => {
      const r = callScript([member] as never, '3');
      expect(r.found).toBe(true);
      expect(r.parts[0]).toEqual({ text: expect.stringContaining('Welcome'), lang: 'en-IN' });
      for (const p of r.parts) expect(p.text).not.toMatch(/undefined/);
    });

    it(`${lang}: SMS slip uses English words`, () => {
      const s = smsSlip(member as never, lang);
      expect(s).toContain('Total savings');
      expect(s).not.toMatch(/undefined/);
    });

    it(`${lang}: receipt label is English`, () => {
      expect(receiptLang(lang)).toBe('en');
      expect(receiptSpeech('472913', receiptLang(lang))).toBe('Receipt number. 4 7 2. 9 1 3.');
    });
  }
});
