/**
 * Small Indic -> roman transliteration for NAMES. Used only to guess the English spelling of a member who is added by
 * voice ("पूजा शर्मा" -> "Pooja Sharma"); the bookkeeper can edit the guess. Not a general transliterator.
 *
 * Devanagari is handled directly. Bengali and Kannada are shifted into the Devanagari block first (the Indic scripts
 * share one code-point layout), so one table serves all three.
 */
import { hasBengali, hasDevanagari, hasKannada, toDevanagari } from './normalize';

const INDEPENDENT: Record<string, string> = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऑ: 'o', ऎ: 'e', ऒ: 'o',
};
const MATRA: Record<string, string> = {
  'ा': 'a', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॆ': 'e', 'ॊ': 'o',
};
const CONSONANT: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n', ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n', प: 'p', फ: 'f', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', ळ: 'l', व: 'v',
  श: 'sh', ष: 'sh', स: 's', ह: 'h',
};
// consonant + nukta
const NUKTA: Record<string, string> = { ड: 'r', ढ: 'rh', क: 'q', ख: 'kh', ग: 'g', ज: 'z', फ: 'f' };

interface Syllable {
  /** consonant letters before the vowel, e.g. "sh", or '' for a vowel-initial syllable */
  onset: string;
  /** vowel text, '' for a consonant with its inherent schwa still to be decided */
  vowel: string;
  /** the inherent "a" of a bare consonant (no matra, no halant) */
  schwa: boolean;
  nasal: string;
}

/** Roman letters for one Devanagari word, with simple schwa deletion. */
function translitWord(word: string): string {
  const chars = [...word.normalize('NFD')];
  const syl: Syllable[] = [];
  let onset = '';
  let i = 0;
  const push = (s: Syllable) => syl.push(s);
  while (i < chars.length) {
    const c = chars[i];
    if (INDEPENDENT[c] !== undefined) {
      push({ onset: '', vowel: INDEPENDENT[c], schwa: false, nasal: '' });
      i++;
    } else if (CONSONANT[c] !== undefined) {
      let roman = CONSONANT[c];
      i++;
      if (chars[i] === '़') {
        roman = NUKTA[c] ?? roman;
        i++;
      }
      onset += roman;
      const next = chars[i];
      if (next === '्') {
        // halant: the consonant joins the next one (conjunct)
        i++;
      } else if (next !== undefined && MATRA[next] !== undefined) {
        push({ onset, vowel: MATRA[next], schwa: false, nasal: '' });
        onset = '';
        i++;
      } else {
        push({ onset, vowel: 'a', schwa: true, nasal: '' });
        onset = '';
      }
    } else if (c === 'ं' || c === 'ँ') {
      if (syl.length) syl[syl.length - 1].nasal = 'n';
      i++;
    } else if (c === 'ः') {
      if (syl.length) syl[syl.length - 1].nasal = 'h';
      i++;
    } else {
      i++; // anything else (zero-width, stray signs) is dropped
    }
  }
  if (onset) push({ onset, vowel: '', schwa: false, nasal: '' }); // word ends in a halant

  // schwa deletion, right to left: the last schwa goes; a medial one goes when the syllable before it has a vowel that
  // stays and the syllable after it keeps its vowel (kam-la, shab-nam), never the first syllable.
  const keeps = syl.map(() => true);
  for (let k = syl.length - 1; k >= 0; k--) {
    const s = syl[k];
    if (!s.schwa) continue;
    if (k === syl.length - 1 && k > 0) {
      keeps[k] = false;
    } else if (k > 0 && k < syl.length - 1) {
      const prevHasVowel = keeps[k - 1] && syl[k - 1].vowel !== '';
      const nextHasVowel = keeps[k + 1] && syl[k + 1].vowel !== '';
      // "Mahato", "Rahul": a schwa after h is kept
      if (prevHasVowel && nextHasVowel && !syl[k].nasal && syl[k].onset !== 'h') keeps[k] = false;
    }
  }
  return syl
    .map((s, k) => {
      // a word-final long ee is written i: Devi, Lakshmi, Rani (but Geeta, Suneeta keep ee inside the word)
      const vowel = k === syl.length - 1 && s.vowel === 'ee' && !s.nasal ? 'i' : s.vowel;
      return s.onset + (keeps[k] ? vowel : '') + s.nasal;
    })
    .join('');
}

function cap(w: string): string {
  return w ? w[0].toUpperCase() + w.slice(1) : w;
}

/**
 * "पूजा शर्मा" -> "Pooja Sharma". Roman input is only title-cased. Returns '' for text with no letters.
 * Bengali and Kannada names are shifted into Devanagari first.
 */
export function romanizeName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      if (hasBengali(w) || hasKannada(w)) w = toDevanagari(w);
      if (hasDevanagari(w)) return cap(translitWord(w.replace(/[​-‍]/g, '')));
      return cap(w.toLowerCase());
    })
    .filter(Boolean)
    .join(' ');
}
