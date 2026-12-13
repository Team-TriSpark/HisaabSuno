/**
 * The gate every language pack must pass (docs/ADDING_A_LANGUAGE.md). It runs over EXTRA_PACKS, so a new pack is
 * checked the moment it is registered, with no edit here. The checks go through the real parser and read-back: they
 * prove the pack is wired in AND that none of its words changed what another language's word means.
 *
 * A failure here names the pack and the word. Fix the pack; do not relax the check.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { answerForMember, type AnswerData } from '@/lib/answers';
import { DEMO_MEMBERS } from '@/lib/demo';
import { cleanMember } from '@/lib/groups';
import { langChipLabel, LANG_NAME, LANG_OPTIONS } from '@/lib/lang-names';
import { firstNameIn, type LangPack, type PackWords } from '@/lib/lang/pack';
import { EXTRA_PACKS } from '@/lib/lang/packs';
import { browserSpeechTag, CORE_LANGS, isRegisteredLang, packFor, REGISTERED_LANGS, SPEECH_TAGS } from '@/lib/lang/registry';
import { parseUtterance } from '@/lib/parse/entry';
import { CATEGORY } from '@/lib/parse/lexicon';
import { judgeName } from '@/lib/parse/names';
import { asciiDigits, canon, localScriptLang, tokenize, toDevanagari } from '@/lib/parse/normalize';
import { isNumberToken, parseAmount, parseNumberWords } from '@/lib/parse/numbers';
import { parseVote, voteQuestion, voteResult, voteUnclear } from '@/lib/parse/vote';
import { buildReadback, callName, passbookSpeech, SPEECH_LANG, warningText } from '@/lib/readback';
import { ttsPlan } from '@/lib/sarvam';
import { sttHints } from '@/lib/voice/hints';
import { benchRoster, fieldsMatch } from '../scripts/bench/score.mjs';
import { SUNITA, roster } from './helpers';
import type { EntryFields, Lang, PackLang, RosterMember, WarningCode } from '@/lib/types';

const PACK_CODES: PackLang[] = ['te', 'ta', 'ml', 'gu', 'pa', 'od'];
const WARNING_CODES: WarningCode[] = [
  'instalment_differs',
  'instalment_exceeds_loan',
  'savings_differs',
  'not_said',
  'instalment_no_loan',
  'already_entered',
  'big_amount',
  'unknown_name',
  'multiple_members',
  'non_integer',
  'duplicate_field',
  'loan_request_no_amount',
  'extra_amount',
];

const list = (s: string) => s.split(/\s+/).filter(Boolean);
/** canonical tokens of a word list, with the word they came from */
const toks = (s: string) => list(s).map((w) => ({ word: w, tok: tokenize(w) }));
const inRange = (ch: string, p: LangPack) => ch.codePointAt(0)! >= p.script.range[0] && ch.codePointAt(0)! <= p.script.range[1];
const entry = (e: Partial<EntryFields>): EntryFields => ({ savings: 0, instalment: 0, interest: 0, fine: 0, loanRequest: 0, absent: false, ...e });

/** A member of the pack's language with no loan, named in the pack's script (Sunita's name shifted into it). */
function memberOf(p: LangPack): RosterMember {
  const base = { nameHi: 'पार्वती देवी', nameLocal: null };
  return {
    id: 50,
    rollNo: 50,
    nameHi: 'पार्वती देवी',
    nameEn: 'Parvati Devi',
    nameLocal: firstNameIn(base, p.script.range),
    lang: p.code,
    savings: 1200,
    loanLeft: 0,
    usualInstalment: 0,
  };
}
const parseFor = (p: LangPack) => {
  const m = memberOf(p);
  const R = [...roster(), m];
  return (text: string) => parseUtterance(text, { roster: R, currentMemberId: m.id });
};

describe('language pack registry', () => {
  it('has at least the Telugu pack', () => {
    expect(EXTRA_PACKS.map((p) => p.code)).toContain('te');
  });
  it('codes are unique, known to the Lang type, and not a core language', () => {
    const codes = EXTRA_PACKS.map((p) => p.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const c of codes) {
      expect(PACK_CODES, c).toContain(c);
      expect(CORE_LANGS as string[], c).not.toContain(c);
    }
    expect(REGISTERED_LANGS).toEqual([...CORE_LANGS, ...codes]);
  });
  it('script blocks do not overlap each other or Devanagari, Bengali, Kannada', () => {
    const blocks: Array<[string, number, number]> = [
      ['devanagari', 0x0900, 0x097f],
      ['bengali', 0x0980, 0x09ff],
      ['kannada', 0x0c80, 0x0cff],
      ...EXTRA_PACKS.map((p): [string, number, number] => [p.code, p.script.range[0], p.script.range[1]]),
    ];
    for (let i = 0; i < blocks.length; i++) {
      for (let j = i + 1; j < blocks.length; j++) {
        const [a, a0, a1] = blocks[i];
        const [b, b0, b1] = blocks[j];
        expect(a1 < b0 || b1 < a0, `${a} and ${b} overlap`).toBe(true);
      }
    }
  });
  it('a pack code that is not registered yet breaks nothing', () => {
    const missing = PACK_CODES.filter((c) => !packFor(c));
    for (const c of missing) {
      expect(isRegisteredLang(c), c).toBe(false);
      expect(LANG_OPTIONS.map((o) => o.code), c).not.toContain(c);
      expect(LANG_NAME[c], c).toBeUndefined();
      expect(langChipLabel(c), c).toBeNull();
      expect(SPEECH_LANG[c], c).toBe(`${c}-IN`);
      expect(() => cleanMember({ nameHi: 'पूजा', lang: c }), c).toThrow(/lang must be one of/);
      // a stored member with such a language is read back in Hindi, never a crash
      const m: RosterMember = { ...roster()[0], lang: c };
      const rb = buildReadback({ member: m, entry: entry({ savings: 100 }), projected: { savings: 2400, loanLeft: 0 } });
      expect(rb.text, c).toContain('सुनीता जी');
      expect(rb.text, c).toContain('100 रुपये बचत');
      expect(passbookSpeech(m), c).toContain('सुनीता जी');
      expect(voteQuestion(m, 5000).text, c).toContain('मंज़ूर');
      expect(voteUnclear(c), c).toContain('मंज़ूर');
      expect(warningText({ code: 'non_integer' }, c), c).toBe('रकम साफ़ नहीं समझ आई।');
      expect(sttHints([m], c), c).toContain('बचत');
      expect(ttsPlan(`${c}-IN`, {}), c).toEqual([{ model: 'bulbul:v3', speaker: 'priya' }]);
    }
  });
  it('the picker lists exactly the registered languages', () => {
    expect(LANG_OPTIONS.map((o) => o.code)).toEqual(REGISTERED_LANGS);
    for (const o of LANG_OPTIONS) {
      expect(o.native.length, o.code).toBeGreaterThan(0);
      expect(o.en).toMatch(/^[A-Z][a-z]+$/);
    }
  });
});

for (const p of EXTRA_PACKS) {
  const parse = parseFor(p);
  const member = memberOf(p);

  describe(`pack ${p.code}: identity and script`, () => {
    it('code, tags, names, status', () => {
      expect(p.bcp47).toMatch(/^[a-z]{2}-IN$/);
      expect(p.bcp47.slice(0, 2)).toBe(p.code);
      if (p.browserTag) expect(p.browserTag).toMatch(/^[a-z]{2}-IN$/);
      expect(SPEECH_TAGS[p.code]).toBe(p.bcp47);
      expect(SPEECH_LANG[p.code]).toBe(p.bcp47);
      expect(browserSpeechTag(p.bcp47)).toBe(p.browserTag ?? p.bcp47);
      expect(p.names.en).toMatch(/^[A-Z][a-z]+$/);
      expect([...p.names.native].every((ch) => inRange(ch, p)), 'native name is written in its own script').toBe(true);
      expect(LANG_NAME[p.code]).toBe(p.names.native);
      expect(langChipLabel(p.code)).toBe(p.names.native);
      expect(['synthetic-only', 'native-reviewed']).toContain(p.status);
      expect(isRegisteredLang(p.code)).toBe(true);
      expect(cleanMember({ nameHi: 'पूजा', lang: p.code }).lang).toBe(p.code);
    });
    it('script block is one of the Indic blocks, 128 code points', () => {
      const [a, b] = p.script.range;
      expect(a % 0x80).toBe(0);
      expect(b).toBe(a + 0x7f);
      expect(a).toBeGreaterThanOrEqual(0x0a00);
      expect(b).toBeLessThanOrEqual(0x0dff);
      expect(p.script.name.length).toBeGreaterThan(0);
    });
    it('ten native digits convert to ASCII', () => {
      const digits = [...p.script.digits];
      expect(digits).toHaveLength(10);
      expect(new Set(digits).size).toBe(10);
      // in every Indic block the digits sit in order at offset 0x66: this catches two digits swapped
      digits.forEach((d, i) => expect(d.codePointAt(0), `digit ${i}`).toBe(p.script.range[0] + 0x66 + i));
      expect(asciiDigits(p.script.digits)).toBe('0123456789');
      expect(parseAmount(`${digits[5]}${digits[0]}${digits[0]}`)).toBe(500);
      expect(parseAmount(`${digits[1]}${digits[2]}${digits[0]}${digits[0]}`)).toBe(1200);
    });
    it('a name in this script is recognised as this language and matches a Devanagari roster name', () => {
      const sunita = firstNameIn({ nameHi: 'सुनीता', nameLocal: null }, p.script.range);
      expect([...sunita].every((ch) => inRange(ch, p))).toBe(true);
      expect(localScriptLang(sunita)).toBe(p.code);
      expect(toDevanagari(sunita)).toBe('सुनीता');
      expect(judgeName(sunita, roster())).toMatchObject({ status: 'matched', memberId: SUNITA });
      expect(cleanMember({ nameHi: sunita }).lang).toBe(p.code);
    });
    it('canonical form is stable (normalising twice changes nothing)', () => {
      for (const w of [...list(p.words.savings), ...list(p.words.stop), ...p.numbers.table.flatMap(([, s]) => list(s))]) {
        expect(canon(canon(w)), w).toBe(canon(w));
      }
    });
  });

  describe(`pack ${p.code}: numbers`, () => {
    const n = p.numbers;
    const rows: Array<[string, number, string]> = [
      ...n.table.map(([v, s]): [string, number, string] => ['table', v, s]),
      ...n.multipliers.map(([v, s]): [string, number, string] => ['multipliers', v, s]),
      ...n.hundreds.map(([v, s]): [string, number, string] => ['hundreds', v, s]),
      ...n.fractions.map(([v, s]): [string, number, string] => ['fractions', v, s]),
    ];

    it('0..99 is complete, or the gaps are listed in `missing`', () => {
      const have = new Set(n.table.map(([v]) => v));
      const missing = new Set(n.missing ?? []);
      for (let v = 0; v <= 99; v++) {
        expect(have.has(v) || missing.has(v), `no word for ${v} (add it, or list it in numbers.missing with a reason)`).toBe(true);
        expect(have.has(v) && missing.has(v), `${v} is both in the table and in missing`).toBe(false);
      }
      for (const [v] of n.table) expect(Number.isInteger(v) && v >= 0 && v <= 99, `table value ${v}`).toBe(true);
    });
    it('multipliers are 100, 1000, 100000 or 10000000, and 100 and 1000 are there', () => {
      const values = n.multipliers.map(([v]) => v);
      for (const v of values) expect([100, 1000, 100000, 10000000]).toContain(v);
      expect(values).toContain(100);
      expect(values).toContain(1000);
    });
    it('hundreds are whole numbers from 100 to 999, fractions end in .5', () => {
      for (const [v] of n.hundreds) expect(Number.isInteger(v) && v >= 100 && v <= 999, `hundreds value ${v}`).toBe(true);
      for (const [v] of n.fractions) expect(v > 0 && v < 100 && v % 1 === 0.5, `fraction value ${v}`).toBe(true);
    });
    it('every spelling is one token', () => {
      for (const [where, , s] of rows) {
        expect(list(s).length, `${where}: empty row`).toBeGreaterThan(0);
        for (const w of list(s)) expect(tokenize(w), `${where}: "${w}"`).toHaveLength(1);
      }
    });
    it('no spelling stands for two values', () => {
      const seen = new Map<string, string>();
      for (const [where, v, s] of rows) {
        for (const w of list(s)) {
          const key = canon(w);
          const mine = `${where}=${v}`;
          const other = seen.get(key);
          expect(other === undefined || other === mine, `"${w}" is ${mine} and also ${other}`).toBe(true);
          seen.set(key, mine);
        }
      }
    });
    it('every spelling parses to its own value (so no other language already owns the word)', () => {
      for (const [where, v, s] of rows) {
        for (const w of list(s)) {
          expect(isNumberToken(canon(w)), `${where}: "${w}"`).toBe(true);
          expect(parseNumberWords(w)?.value, `${where}: "${w}" should be ${v}`).toBe(v);
        }
      }
    });
    it('numbers compose: n hundred, n thousand, thousand + hundreds', () => {
      const first = (v: number, from: Array<[number, string]>) => list(from.find(([x]) => x === v)![1])[0];
      const hundred = n.multipliers.find(([v]) => v === 100)![1];
      const thousand = n.multipliers.find(([v]) => v === 1000)![1];
      for (const h of list(hundred)) {
        expect(parseAmount(`${first(5, n.table)} ${h}`), `5 × "${h}"`).toBe(500);
      }
      for (const t of list(thousand)) {
        expect(parseAmount(`${first(2, n.table)} ${t}`), `2 × "${t}"`).toBe(2000);
        expect(parseAmount(`${first(2, n.table)} ${t} ${first(5, n.table)} ${list(hundred)[0]}`), `2 "${t}" 5 hundred`).toBe(2500);
      }
      for (const [v, s] of n.hundreds) {
        for (const w of list(s)) expect(parseAmount(`${w} ${first(50, n.table)}`), `"${w}" + 50`).toBe(v + 50);
      }
      for (const [v, s] of n.fractions) {
        for (const w of list(s)) expect(parseAmount(`${w} ${list(thousand)[0]}`), `"${w}" thousand`).toBe(v * 1000);
      }
      // two plain numbers in a row are two numbers
      expect(parseNumberWords(`${first(5, n.table)} ${first(6, n.table)}`)?.value).toBe(5);
    });
    it('tens then unit joins only when the pack says so', () => {
      const first = (v: number) => list(n.table.find(([x]) => x === v)![1])[0];
      if (![20, 5].every((v) => n.table.some(([x]) => x === v))) return;
      expect(parseNumberWords(`${first(20)} ${first(5)}`)?.value).toBe(n.tensThenUnit ? 25 : 20);
      if (n.tensThenUnit) {
        for (const [tv, ts] of n.table.filter(([v]) => v >= 20 && v % 10 === 0)) {
          for (const t of list(ts)) {
            for (let u = 1; u <= 9; u++) expect(parseAmount(`${t} ${first(u)}`), `"${t}" + ${u}`).toBe(tv + u);
          }
        }
        // ten and the teens never take a unit
        expect(parseNumberWords(`${first(10)} ${first(5)}`)?.value).toBe(10);
      }
    });
  });

  describe(`pack ${p.code}: words`, () => {
    const w = p.words;
    const flat: Array<[string, string]> = [
      ...(Object.entries(w).filter(([k]) => k !== 'home' && k !== 'absentPhrases') as Array<[string, string]>),
      ...Object.entries(w.home).map(([k, v]): [string, string] => [`home.${k}`, v]),
    ];
    /** lists whose words each mean exactly one thing to the entry parser */
    const exclusive: Array<keyof PackWords> = ['savings', 'instalment', 'interest', 'fine', 'loan', 'request', 'confirm', 'reject', 'next', 'back', 'endVerbs', 'absent'];

    it('every list has words, each a single token in the pack script', () => {
      for (const [name, words] of flat) {
        expect(list(words).length, `${name} is empty`).toBeGreaterThan(0);
        for (const { word, tok } of toks(words)) {
          expect(tok, `${name}: "${word}" must be one word`).toHaveLength(1);
          expect([...tok[0]].some((ch) => inRange(ch, p)), `${name}: "${word}" is not in ${p.script.name} script`).toBe(true);
        }
      }
    });
    it('absent phrases are two or more words in the pack script', () => {
      for (const phrase of w.absentPhrases ?? []) {
        const parts = phrase.split(/\s+/).filter(Boolean);
        expect(parts.length, `"${phrase}" should be two or more words (one word goes in absent)`).toBeGreaterThan(1);
        for (const part of parts) expect([...part].some((ch) => inRange(ch, p)), `"${phrase}" is not in ${p.script.name} script`).toBe(true);
      }
    });
    it('no word is also a number word', () => {
      for (const [name, words] of flat) {
        for (const { word, tok } of toks(words)) expect(isNumberToken(tok[0]), `${name}: "${word}" is a number word`).toBe(false);
      }
    });
    it('no word sits in two lists with different meanings', () => {
      const seen = new Map<string, string>();
      for (const name of exclusive) {
        for (const { word, tok } of toks(w[name] as string)) {
          const other = seen.get(tok[0]);
          expect(other === undefined || other === name, `"${word}" is in ${name} and ${other}`).toBe(true);
          seen.set(tok[0], name);
        }
      }
      const set = (s: string) => new Set(toks(s).map((x) => x.tok[0]));
      const stop = set(w.stop);
      // a stopword is skipped before it can mean anything: money, loan, command and absent words must not be one
      for (const name of exclusive.filter((k) => k !== 'confirm' && k !== 'reject')) {
        for (const { word, tok } of toks(w[name] as string)) expect(stop.has(tok[0]), `"${word}" (${name}) is also a stopword`).toBe(false);
      }
      const reject = set(w.reject);
      const confirm = set(w.confirm);
      for (const { word, tok } of toks(w.negation)) expect(reject.has(tok[0]), `negation "${word}" must also be in reject`).toBe(true);
      for (const { word, tok } of toks(w.voteApprove)) {
        expect(reject.has(tok[0]) || set(w.voteReject).has(tok[0]), `voteApprove "${word}" is also a no-word`).toBe(false);
      }
      for (const { word, tok } of toks(w.voteReject)) expect(confirm.has(tok[0]), `voteReject "${word}" is also a yes-word`).toBe(false);
      for (const { word, tok } of toks(w.home.nameEnd)) expect(set(w.home.member).has(tok[0]), `nameEnd "${word}"`).toBe(false);
    });

    // The checks below run the real parser on every word, so they also catch a clash with ANOTHER language's lists.
    it('every money word files its amount under the right heading', () => {
      for (const field of ['savings', 'instalment', 'interest', 'fine'] as const) {
        for (const word of list(w[field])) {
          expect(CATEGORY.get(tokenize(word)[0]), `"${word}"`).toBe(field);
          for (const text of [`${word} 700`, `700 ${word}`]) {
            const r = parse(text);
            expect(r.intent, text).toBe('entry');
            expect(r.fields, text).toEqual({ [field]: 700 });
            expect(r.ambiguousAmount, text).toBeUndefined();
          }
        }
      }
    });
    it('money words work around digits with the rupee word, in native digits too', () => {
      const d = [...p.script.digits];
      const s = list(w.savings)[0];
      const i = list(w.instalment)[0];
      const rupee = p.readback.rupee;
      expect(parse(`${s} 100 ${rupee} ${i} 500 ${rupee}`).fields).toEqual({ savings: 100, instalment: 500 });
      expect(parse(`100 ${rupee} ${s}, 500 ${rupee} ${i}.`).fields).toEqual({ savings: 100, instalment: 500 });
      expect(parse(`${d[1]}${d[0]}${d[0]} ${s} ${d[5]}${d[0]}${d[0]} ${i}`).fields).toEqual({ savings: 100, instalment: 500 });
      expect(parse(`₹100 ${s}`).fields).toEqual({ savings: 100 });
    });
    it('a loan word needs a request word', () => {
      for (const loan of list(w.loan)) {
        expect(parse(`${loan} 5000`).fields.loanRequest, `"${loan}" alone`).toBeUndefined();
        for (const req of list(w.request)) {
          const text = `5000 ${loan} ${req}`;
          expect(parse(text).fields, text).toEqual({ loanRequest: 5000 });
        }
      }
    });
    it('yes and no', () => {
      for (const word of list(w.confirm)) expect(parse(word).intent, `"${word}"`).toBe('confirm');
      for (const word of list(w.reject)) expect(parse(word).intent, `"${word}"`).toBe('reject');
      const r = parse(`${list(w.reject)[0]} ${list(w.instalment)[0]} 400`);
      expect(r.intent).toBe('reject');
      expect(r.fields).toEqual({ instalment: 400 });
    });
    it('next, back, end', () => {
      for (const [words, cmd] of [
        [w.next, 'next'],
        [w.back, 'back'],
        [w.endVerbs, 'end'],
      ] as const) {
        for (const word of list(words)) {
          const r = parse(word);
          expect(r.intent, `"${word}"`).toBe('command');
          expect(r.command, `"${word}"`).toBe(cmd);
        }
      }
      const withMeeting = parse(`${list(w.meeting)[0]} ${list(w.endVerbs)[0]}`);
      expect(withMeeting.command).toBe('end');
      const withFiller = parse(`${list(w.next)[0]} ${list(w.commandFillers)[0]}`);
      expect(withFiller.command).toBe('next');
    });
    it('absent', () => {
      for (const word of list(w.absent)) {
        expect(parse(word).fields, `"${word}"`).toEqual({ absent: true });
        expect(parse(`${member.nameLocal} ${word}`).fields, `"${word}"`).toEqual({ absent: true });
      }
    });
    it('stopwords, fillers and bare keywords never become an amount or a member', () => {
      for (const word of [...list(w.stop), ...list(w.commandFillers), ...list(w.meeting), ...list(w.savings), ...list(w.loan), ...list(w.request)]) {
        const r = parse(word);
        expect(r.fields, `"${word}"`).toEqual({});
        expect(r.ambiguousAmount, `"${word}"`).toBeUndefined();
        expect(['none', 'unknown'], `"${word}" matched a member`).toContain(r.nameMatch.status);
      }
      // stopwords around an entry change nothing
      const s = list(w.savings)[0];
      for (const stop of list(w.stop)) {
        const text = `${stop} ${s} 100 ${stop}`;
        const r = parse(text);
        expect(r.fields, text).toEqual({ savings: 100 });
        expect(r.memberId, text).toBe(member.id);
        expect(r.warnings, text).toEqual([]);
      }
    });
    it('vote words', () => {
      for (const word of list(w.voteApprove)) expect(parseVote(word), `"${word}"`).toBe('approve');
      for (const word of list(w.voteReject)) expect(parseVote(word), `"${word}"`).toBe('reject');
      for (const word of list(w.confirm)) expect(parseVote(word), `"${word}"`).toBe('approve');
      for (const word of list(w.negation)) {
        expect(parseVote(word), `"${word}"`).toBe('reject');
        expect(parseVote(`${list(w.voteApprove)[0]} ${word}`), `approve + "${word}"`).toBe('reject');
      }
      expect(parseVote(`${list(w.confirm)[0]} ${list(w.negation)[0]}`)).toBeNull();
    });
  });

  describe(`pack ${p.code}: sentences`, () => {
    const t = p.readback;
    /** only the pack's script, digits, spaces and punctuation: no Latin, no other Indic script */
    const clean = (s: string) => [...s].every((ch) => inRange(ch, p) || /[0-9\s.,?!'"‘’“”:;()\-–‌‍।]/.test(ch));

    it('fixed words are there, in the pack script', () => {
      for (const k of ['rupee', 'savings', 'instalment', 'interest', 'fine', 'and', 'honorific', 'question'] as const) {
        expect(t[k].trim().length, k).toBeGreaterThan(0);
        expect(clean(t[k]), `${k}: "${t[k]}"`).toBe(true);
      }
      // the words the app SAYS for the four headings are words it also UNDERSTANDS
      for (const field of ['savings', 'instalment', 'interest', 'fine'] as const) {
        expect(CATEGORY.get(tokenize(t[field])[0]), `readback.${field} "${t[field]}" is not in words.${field}`).toBe(field);
      }
      expect(parse(`500 ${t.rupee} ${t.savings}`).fields).toEqual({ savings: 500 });
    });
    it('every template returns text that carries its name and amounts', () => {
      const name = t.name(member);
      expect(name).toContain(member.nameLocal!);
      expect(t.deposit('NAME', 'PARTS')).toContain('NAME');
      expect(t.deposit('NAME', 'PARTS')).toContain('PARTS');
      expect(t.noDeposit('NAME')).toContain('NAME');
      expect(t.loanRequest('54321')).toContain('54321');
      expect(t.balances('54321', 678, '678')).toContain('54321');
      expect(t.balances('54321', 678, '678')).toContain('678');
      expect(t.balances('54321', 0, '0')).toContain('54321');
      expect(t.balances('54321', 0, '0')).not.toBe(t.balances('54321', 678, '678'));
      expect(t.absent('NAME')).toContain('NAME');
    });
    it('all thirteen warnings are translated and carry their numbers', () => {
      const params: Record<string, number | string> = { usual: '54321', loanLeft: '54321', weekly: '54321', amount: '54321', heard: 'HEARD', what: 'both', field: 'savings', value: 1.5 };
      for (const code of WARNING_CODES) {
        const f = t.warnings[code];
        expect(f, `warnings.${code} is missing`).toBeTypeOf('function');
        const text = f!(params);
        expect(text.trim().length, code).toBeGreaterThan(0);
        expect(clean(text.replace('HEARD', '')), `${code}: "${text}"`).toBe(true);
      }
      for (const code of ['instalment_differs', 'instalment_exceeds_loan', 'savings_differs', 'big_amount', 'extra_amount'] as const) {
        expect(t.warnings[code]!(params), code).toContain('54321');
      }
      expect(t.warnings.unknown_name!(params)).toContain('HEARD');
      const notSaid = ['both', 'savings', 'instalment'].map((what) => t.warnings.not_said!({ what }));
      expect(new Set(notSaid).size, 'not_said has three different sentences').toBe(3);
    });
    it('a full read-back is in the pack script only and says every amount', () => {
      const rb = buildReadback({
        member,
        entry: entry({ savings: 110, instalment: 520, interest: 35, fine: 45 }),
        projected: { savings: 1310, loanLeft: 2480 },
        warnings: [{ code: 'big_amount', params: { amount: 60000 } }],
      });
      expect(rb.lang).toBe(p.code);
      expect(clean(rb.text), rb.text).toBe(true);
      for (const amount of ['110', '520', '35', '45', '1,310', '2,480', '60,000']) expect(rb.text, amount).toContain(amount);
      for (const amount of ['1310', '2480', '60000']) expect(rb.speech, amount).toContain(amount);
      expect(rb.text.endsWith(t.question)).toBe(true);
      expect(rb.text).toContain(callName(member));
    });
    it('absent, nothing paid, loan request', () => {
      const absent = buildReadback({ member, entry: entry({ absent: true }), projected: { savings: 1200, loanLeft: 0 } });
      expect(absent.text).toBe(`${t.absent(t.name(member))} ${t.question}`);
      expect(clean(absent.text), absent.text).toBe(true);
      const nothing = buildReadback({ member, entry: entry({}), projected: { savings: 1200, loanLeft: 0 } });
      expect(nothing.text).toContain(t.noDeposit(t.name(member)));
      const loan = buildReadback({ member, entry: entry({ loanRequest: 5000 }), projected: { savings: 1200, loanLeft: 0 } });
      expect(loan.text).toContain('5,000');
      expect(clean(loan.text), loan.text).toBe(true);
    });
    it('a member with only a Devanagari name is still called in the pack script', () => {
      const m: RosterMember = { ...member, nameLocal: null };
      expect(clean(callName(m)), callName(m)).toBe(true);
      expect(clean(passbookSpeech(m)), passbookSpeech(m)).toBe(true);
    });
    it('balance answers and the loan vote', () => {
      const data: AnswerData = { members: [{ ...member, loanLeft: 800 }], totalSavings: 0, loansOutstanding: 0, openMeeting: null, afterToday: null };
      const sav = answerForMember(member.id, 'savings', data);
      expect(sav.lang).toBe(p.code);
      expect(sav.speech).toContain('1200');
      expect(clean(sav.speech), sav.speech).toBe(true);
      const loan = answerForMember(member.id, 'loan', data);
      expect(loan.speech).toContain('800');
      expect(clean(loan.speech), loan.speech).toBe(true);
      expect(clean(p.answers.loan('NAME', '0', 0).replace('NAME', '')), 'answers.loan with no loan').toBe(true);
      expect(p.answers.loan('NAME', '0', 0)).not.toBe(p.answers.loan('NAME', '0', 5));

      const q = voteQuestion(member, 5000);
      expect(q.text).toContain('5,000');
      expect(q.speech).toContain('5000');
      expect(clean(q.text), q.text).toBe(true);
      for (const v of ['approve', 'reject'] as const) {
        const r = voteResult(member, 5000, v);
        expect(r.text, v).toContain('5,000');
        expect(clean(r.text), r.text).toBe(true);
      }
      expect(voteResult(member, 5000, 'approve').text).not.toBe(voteResult(member, 5000, 'reject').text);
      expect(clean(voteUnclear(p.code)), voteUnclear(p.code)).toBe(true);
    });
  });

  describe(`pack ${p.code}: voice`, () => {
    it('hints: a few key words the pack itself understands', () => {
      expect(p.hints.length).toBeGreaterThanOrEqual(5);
      expect(p.hints.length).toBeLessThanOrEqual(15);
      for (const h of p.hints) {
        expect(h.length, h).toBeLessThanOrEqual(64);
        expect(tokenize(h), h).toHaveLength(1);
      }
      expect(sttHints([member], p.code)).toContain(p.hints[0]);
    });
    it('the speaking plan always ends on Bulbul v3', () => {
      const plan = ttsPlan(p.bcp47, {});
      expect(plan[plan.length - 1]).toEqual({ model: 'bulbul:v3', speaker: 'priya' });
      if (p.voice.v4Speaker) {
        expect(p.voice.v4Speaker).toContain(`_${p.code}_`);
        expect(plan[0]).toEqual({ model: 'bulbul:v4-flash', speaker: p.voice.v4Speaker });
      } else {
        expect(plan).toHaveLength(1);
      }
    });
  });

  describe(`pack ${p.code}: bench phrases`, () => {
    const file = path.join(__dirname, `../scripts/bench/phrases-${p.code}.json`);
    interface Phrase {
      id: string;
      lang: string;
      current: number;
      text: string;
      expect: { memberId: number; fields: Record<string, number | boolean> };
    }
    it(`scripts/bench/phrases-${p.code}.json has at least 12 phrases and the parser reads each one as expected`, () => {
      expect(existsSync(file), `missing ${file}`).toBe(true);
      const doc = JSON.parse(readFileSync(file, 'utf8')) as { lang: string; edgeVoice?: string; phrases: Phrase[] };
      expect(doc.lang).toBe(p.code);
      if (doc.edgeVoice) expect(doc.edgeVoice.startsWith(`${p.browserTag ?? p.bcp47}-`), `edgeVoice ${doc.edgeVoice}`).toBe(true);
      expect(doc.phrases.length).toBeGreaterThanOrEqual(12);
      const ids = doc.phrases.map((x) => x.id);
      expect(new Set(ids).size).toBe(ids.length);
      const R = benchRoster(DEMO_MEMBERS) as RosterMember[];
      const kinds = new Set<string>();
      for (const ph of doc.phrases) {
        expect(ph.id).toMatch(new RegExp(`^${p.code}-\\d\\d$`));
        expect(ph.lang).toBe(p.code);
        const r = parseUtterance(ph.text, { roster: R, currentMemberId: ph.current });
        expect(fieldsMatch(ph.expect, r), `${ph.id} "${ph.text}" -> ${JSON.stringify(r.fields)} member ${r.memberId}`).toBe(true);
        for (const k of Object.keys(ph.expect.fields)) kinds.add(k);
      }
      // the set covers every kind of entry
      for (const k of ['savings', 'instalment', 'interest', 'fine', 'loanRequest', 'absent']) expect(kinds, `no phrase with ${k}`).toContain(k);
    });
  });
}

describe('language packs leave the five core languages alone', () => {
  const R = roster();
  const parse = (text: string) => parseUtterance(text, { roster: R, currentMemberId: SUNITA });
  it('the reference entries still parse', () => {
    expect(parse('सौ बचत पाँच सौ किस्त').fields).toEqual({ savings: 100, instalment: 500 });
    expect(parse('शंभर बचत पाचशे हप्ता').fields).toEqual({ savings: 100, instalment: 500 });
    expect(parse('একশো সঞ্চয় পাঁচশো কিস্তি').fields).toEqual({ savings: 100, instalment: 500 });
    expect(parse('ನೂರು ಉಳಿತಾಯ ಐನೂರು ಕಂತು').fields).toEqual({ savings: 100, instalment: 500 });
    expect(parse('one hundred savings five hundred instalment').fields).toEqual({ savings: 100, instalment: 500 });
  });
  it('core languages keep their own tags, names and sentences', () => {
    const langs: Lang[] = ['hi', 'mr', 'bn', 'kn', 'en'];
    expect(langs.map((l) => SPEECH_LANG[l])).toEqual(['hi-IN', 'mr-IN', 'bn-IN', 'kn-IN', 'en-IN']);
    expect(langs.map((l) => LANG_NAME[l])).toEqual(['हिंदी', 'मराठी', 'বাংলা', 'ಕನ್ನಡ', 'English']);
    expect(browserSpeechTag('hi-IN')).toBe('hi-IN');
    expect(cleanMember({ nameHi: 'पूजा' }).lang).toBe('hi');
    expect(cleanMember({ nameHi: 'Pooja' }).lang).toBe('hi');
    expect(cleanMember({ nameHi: 'ಲತಾ' }).lang).toBe('kn');
    expect(cleanMember({ nameHi: 'ಲತಾ', lang: 'hi' }).lang).toBe('hi');
  });
});
