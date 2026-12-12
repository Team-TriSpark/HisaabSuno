/**
 * Fuzzy matching of a spoken name against the roster.
 *
 * No transliteration is needed: every roster member has a Devanagari and a roman name, so a Devanagari
 * token is compared with the Devanagari first names and a roman token with the roman first names.
 * Both sides pass through the same loose "sound key", which folds the differences speech-to-text
 * produces (long/short vowels, e/i, o/u, h after a consonant, doubled letters).
 */
import { canonRoman, hasBengali, hasDevanagari, hasKannada, normDevanagari, tokenize, toDevanagari } from './normalize';
import type { RosterMember } from '../types';

/** Loose phonetic key of one name token. */
export function soundKey(token: string): string {
  // Bengali and Kannada names are compared in the Devanagari block (same code-point layout), see toDevanagari().
  if (hasBengali(token) || hasKannada(token)) token = toDevanagari(token);
  if (hasDevanagari(token)) {
    return normDevanagari(token)
      .replace(/ऎ|ए/g, 'इ')
      .replace(/ॆ/g, 'ि')
      .replace(/ऒ/g, 'उ')
      .replace(/ॊ/g, 'ु')
      .replace(/ी/g, 'ि')
      .replace(/ू/g, 'ु')
      .replace(/ई/g, 'इ')
      .replace(/ऊ/g, 'उ')
      .replace(/ँ/g, 'ं')
      .replace(/[्]/g, '') // halant: conjunct vs. plain consonant spelling
      .replace(/ए/g, 'इ')
      .replace(/े/g, 'ि')
      .replace(/ो/g, 'ु')
      .replace(/ओ/g, 'उ')
      .replace(/ह/g, '')
      .replace(/(.)\1+/g, '$1');
  }
  return canonRoman(token)
    .replace(/y/g, 'i')
    .replace(/e/g, 'i')
    .replace(/o/g, 'u')
    .replace(/h/g, '')
    .replace(/v/g, 'b')
    .replace(/([a-z])\1+/g, '$1');
}

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/** 1 = identical sound keys, 0 = nothing in common. */
export function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  const d = levenshtein(a, b);
  return 1 - d / Math.max(a.length, b.length);
}

/** First-name sound keys of a member: Devanagari, roman, and (when she has one) her local-script name. */
export function memberKeys(m: Pick<RosterMember, 'nameHi' | 'nameEn'> & { nameLocal?: string | null }): {
  hi: string;
  en: string;
  local: string;
} {
  const hi = tokenize(m.nameHi)[0] ?? '';
  const en = tokenize(m.nameEn)[0] ?? '';
  const local = m.nameLocal ? (tokenize(m.nameLocal)[0] ?? '') : '';
  return { hi: soundKey(hi), en: soundKey(en), local: local ? soundKey(local) : '' };
}

export interface NameScore {
  memberId: number;
  score: number;
}

/** Score a spoken token against every member. Sorted best first. */
export function scoreName(token: string, roster: RosterMember[]): NameScore[] {
  if (token.length < 2 || /^\d/.test(token)) return [];
  const key = soundKey(token);
  const indic = hasDevanagari(token) || hasBengali(token) || hasKannada(token);
  const scores = roster.map((m) => {
    const k = memberKeys(m);
    const score = indic ? Math.max(similarity(key, k.hi), similarity(key, k.local)) : similarity(key, k.en);
    return { memberId: m.id, score };
  });
  return scores.sort((x, y) => y.score - x.score);
}

export type NameVerdict =
  | { status: 'matched'; memberId: number; score: number }
  | { status: 'ambiguous'; candidates: number[]; score: number }
  | { status: 'none' };

/**
 * Decide what a token means:
 *  - an exact sound match is a match, unless two members share the same key (then ambiguous)
 *  - a fuzzy match needs a clear lead over the runner-up, otherwise ask "Sunita or Sunaina?"
 */
export function judgeName(token: string, roster: RosterMember[]): NameVerdict {
  const scores = scoreName(token, roster);
  if (!scores.length) return { status: 'none' };
  const [best, second] = scores;
  // A 4-letter key with one wrong letter still scores 0.75: too loose, "mera" would become "Meena". Short keys must match exactly.
  if (soundKey(token).length <= 4 && best.score < 0.99) return { status: 'none' };
  if (best.score >= 0.99) {
    const ties = scores.filter((s) => s.score >= 0.99).map((s) => s.memberId);
    if (ties.length > 1) return { status: 'ambiguous', candidates: ties, score: best.score };
    return { status: 'matched', memberId: best.memberId, score: best.score };
  }
  if (best.score >= 0.7) {
    if (second && second.score >= 0.6 && best.score - second.score < 0.15) {
      return { status: 'ambiguous', candidates: [best.memberId, second.memberId], score: best.score };
    }
    return { status: 'matched', memberId: best.memberId, score: best.score };
  }
  return { status: 'none' };
}
