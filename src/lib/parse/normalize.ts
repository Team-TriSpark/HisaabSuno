/**
 * Text normalisation shared by every parser module.
 *
 * Speech-to-text output arrives in many shapes: Devanagari with or without nukta and chandrabindu,
 * roman Hindi with creative spelling, digits in ASCII or Devanagari, with or without commas.
 * Everything is reduced to one canonical form here so the tables elsewhere stay small.
 */

import { EXTRA_PACKS } from '../lang/packs';
import type { LangPack } from '../lang/pack';
import type { Lang } from '../types';

const DEVANAGARI_DIGITS = '०१२३४५६७८९';
const BENGALI_DIGITS = '০১২৩৪৫৬৭৮৯';
const KANNADA_DIGITS = '೦೧೨೩೪೫೬೭೮೯';

/** native digit -> ASCII digit, for the three built-in scripts and every language pack's script */
const DIGIT = new Map<string, string>();
for (const digits of [DEVANAGARI_DIGITS, BENGALI_DIGITS, KANNADA_DIGITS, ...EXTRA_PACKS.map((p) => p.script.digits)]) {
  [...digits].forEach((ch, i) => DIGIT.set(ch, String(i)));
}

/** Replace Devanagari, Bengali, Kannada and every pack script's digits with ASCII digits. */
export function asciiDigits(s: string): string {
  let out = '';
  for (const ch of s) out += DIGIT.get(ch) ?? ch;
  return out;
}

/** The language pack whose script block has a letter in `s` (Telugu text -> the Telugu pack), if any. */
export function packOfScript(s: string): LangPack | undefined {
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c <= 0x097f || c > 0x0dff) continue; // not in a pack's Indic block: cheap exit for roman, digits, Devanagari
    for (const p of EXTRA_PACKS) if (c >= p.script.range[0] && c <= p.script.range[1]) return p;
  }
  return undefined;
}

/** Text in an Indic script other than Devanagari: Bengali, Kannada, or a pack's script. */
export function hasLocalScript(s: string): boolean {
  return hasBengali(s) || hasKannada(s) || packOfScript(s) !== undefined;
}

/** Any Indic script the app knows, Devanagari included. */
export function hasIndicScript(s: string): boolean {
  return hasDevanagari(s) || hasLocalScript(s);
}

/** The language a name's script points to: Kannada letters -> 'kn', Telugu -> 'te'. null for Devanagari and roman. */
export function localScriptLang(s: string): Lang | null {
  if (hasKannada(s)) return 'kn';
  if (hasBengali(s)) return 'bn';
  return packOfScript(s)?.code ?? null;
}

export function hasDevanagari(s: string): boolean {
  return /[\u0900-\u097F]/.test(s);
}
export function hasBengali(s: string): boolean {
  return /[\u0980-\u09FF]/.test(s);
}
export function hasKannada(s: string): boolean {
  return /[\u0C80-\u0CFF]/.test(s);
}

/** Bengali canonical form: drop nukta (য় == য, ড় == ড) and chandrabindu (পাঁচ == পাচ), which STT spells both ways. */
export function normBengali(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u09BC\u0981]/g, '')
    .normalize('NFC');
}

/** Kannada canonical form: NFC, plus the common anusvara spelling of a final nasal is left alone. */
export function normKannada(s: string): string {
  return s.normalize('NFC');
}

/**
 * The Indic scripts share one code-point layout (ISCII): Devanagari U+0900.., Bengali U+0980.., Kannada U+0C80..
 * The scripts of the language packs (Telugu U+0C00.. and the rest) follow the same layout.
 * Shifting a Bengali, Kannada or pack-script token into the Devanagari block lets the name matcher compare it with the
 * Devanagari roster names without a transliteration table.
 */
export function toDevanagari(s: string): string {
  let out = '';
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c >= 0x0980 && c <= 0x09ff) out += String.fromCodePoint(c - 0x80);
    else if (c >= 0x0c80 && c <= 0x0cff) out += String.fromCodePoint(c - 0x380);
    else {
      // a language pack's script: the same layout, shifted by its block start
      const p = c > 0x097f && c <= 0x0dff ? EXTRA_PACKS.find((x) => c >= x.script.range[0] && c <= x.script.range[1]) : undefined;
      out += p ? String.fromCodePoint(c - p.script.range[0] + 0x0900) : ch;
    }
  }
  return out;
}

/**
 * Devanagari canonical form: decompose, drop nukta (U+093C), turn chandrabindu (U+0901) into anusvara
 * (U+0902), recompose. So क़िस्त == किस्त, हज़ार == हजार, हाँ == हां, डेढ़ == डेढ.
 */
export function normDevanagari(s: string): string {
  return s
    .normalize('NFD')
    .replace(/़/g, '')
    .replace(/ँ/g, 'ं')
    .replace(/॑|॒/g, '')
    .normalize('NFC');
}

/**
 * Roman canonical form: lowercase, long vowels collapsed, w/v and z/j merged, doubled letters collapsed,
 * "chh" -> "ch". It is lossy on purpose. It is applied to BOTH the tables and the input, so
 * "paanch", "panch" and "paanc" meet in the middle.
 */
export function canonRoman(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/chh/g, 'ch')
    .replace(/aa/g, 'a')
    .replace(/ee/g, 'i')
    .replace(/ii/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/ph/g, 'f')
    .replace(/([a-z])\1+/g, '$1');
}

/** Canonical form of a single token (Devanagari or roman). */
export function canon(token: string): string {
  const t = asciiDigits(token).replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').trim();
  if (hasDevanagari(t)) return normDevanagari(t);
  if (hasBengali(t)) return normBengali(t);
  if (hasKannada(t)) return normKannada(t);
  const pack = packOfScript(t);
  if (pack) return pack.script.normalize ? pack.script.normalize(t) : t.normalize('NFC');
  if (/^\d+(\.\d+)?$/.test(t)) return t;
  return canonRoman(t);
}

/**
 * Clean a raw transcript into a list of canonical tokens.
 * - digits: "5,000", "₹500", "५००", "500बचत", "5k" all become clean number tokens
 * - punctuation becomes spaces
 */
export function tokenize(raw: string): string[] {
  let s = asciiDigits(raw.normalize('NFC'));
  // thousands separators: 1,200 / 12,00,000 / 5,000
  for (let i = 0; i < 4; i++) s = s.replace(/(\d),(\d{2,3})(?!\d)/g, '$1$2');
  // "5k" / "5 k" -> "5 hazaar"
  s = s.replace(/(\d)\s*k\b/gi, '$1 hazaar ');
  // currency marks and sentence punctuation
  s = s.replace(/[₹]/g, ' rupaye ').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').replace(/[,;:!?"“”'‘’()\[\]{}।|/\\]+/g, ' ');
  // "पाँच-सौ", "500/-", "five–hundred": a dash between words is just a space
  s = s.replace(/[-\u2010-\u2015]+/g, ' ');
  // a dot that is not a decimal point
  s = s.replace(/\.(?!\d)/g, ' ').replace(/(?<!\d)\./g, ' ');
  // split digit <-> letter boundaries
  s = s.replace(/(\d)([^\d\s.])/g, '$1 $2').replace(/([^\d\s.])(\d)/g, '$1 $2');
  return s
    .split(/\s+/)
    .filter(Boolean)
    .map(canon)
    .filter(Boolean);
}

/** Canon of a phrase given as plain words ("nahi aayi") -> array of canonical tokens. */
export function phraseTokens(phrase: string): string[] {
  return tokenize(phrase);
}

/** Does `tokens` contain the token sequence `seq` starting at index i? */
export function matchAt(tokens: string[], i: number, seq: string[]): boolean {
  if (i + seq.length > tokens.length) return false;
  for (let k = 0; k < seq.length; k++) if (tokens[i + k] !== seq[k]) return false;
  return true;
}
