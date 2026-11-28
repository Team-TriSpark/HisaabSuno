/**
 * Text normalisation shared by every parser module.
 *
 * Speech-to-text output arrives in many shapes: Devanagari with or without nukta and chandrabindu,
 * roman Hindi with creative spelling, digits in ASCII or Devanagari, with or without commas.
 * Everything is reduced to one canonical form here so the tables elsewhere stay small.
 */

const DEVANAGARI_DIGITS = '०१२३४५६७८९';

/** Replace Devanagari digits with ASCII digits. */
export function asciiDigits(s: string): string {
  let out = '';
  for (const ch of s) {
    const i = DEVANAGARI_DIGITS.indexOf(ch);
    out += i >= 0 ? String(i) : ch;
  }
  return out;
}

export function hasDevanagari(s: string): boolean {
  return /[ऀ-ॿ]/.test(s);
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
  const t = asciiDigits(token).trim();
  if (hasDevanagari(t)) return normDevanagari(t);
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
  s = s.replace(/[₹]/g, ' rupaye ').replace(/[,;:!?"“”'‘’()\[\]{}।|/\\]+/g, ' ');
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
