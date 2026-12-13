/**
 * Number words -> numbers. Hindi (Devanagari and roman), English, digits, and the Indian
 * fractional forms (dedh, dhai, saadhe, paune, sawa).
 *
 * Pure module: no I/O, no framework. All tables are keyed by the canonical token form, so every
 * spelling variant in `canon()` lands on the same key.
 */
import { canon, tokenize } from './normalize';
import { EXTRA_PACKS } from '../lang/packs';
import {
  BENGALI_FRACTIONS,
  BENGALI_HUNDREDS,
  BENGALI_MODIFIERS,
  BENGALI_MULTIPLIERS,
  BENGALI_TABLE,
  KANNADA_FRACTIONS,
  KANNADA_HUNDREDS,
  KANNADA_MULTIPLIERS,
  KANNADA_TABLE,
  MARATHI_FRACTIONS,
  MARATHI_HUNDREDS,
  MARATHI_MODIFIERS,
  MARATHI_MULTIPLIERS,
  MARATHI_TABLE,
} from './numbers-indic';

/**
 * Hindi 0..99. Each row: value, then Devanagari spellings, then roman spellings (space separated).
 * Every Hindi number from 11 to 99 is irregular, hence a full table, not a rule.
 */
export const HINDI_TABLE: Array<[number, string, string]> = [
  [0, 'शून्य सुन्ना', 'shunya shunay zero'],
  [1, 'एक', 'ek'],
  [2, 'दो', 'do'],
  [3, 'तीन', 'teen tin'],
  [4, 'चार', 'chaar char'],
  [5, 'पांच पाँच पाच', 'paanch panch pach paanc'],
  [6, 'छह छः छे छ छै', 'chhe chhah che chhai chah chheh'],
  [7, 'सात', 'saat sat'],
  [8, 'आठ', 'aath ath'],
  [9, 'नौ नो', 'nau no'],
  [10, 'दस', 'das dus'],
  [11, 'ग्यारह ग्यारा', 'gyarah gyaarah gyara giyarah'],
  [12, 'बारह बारा', 'barah baarah bara'],
  [13, 'तेरह तेरा', 'terah terha tera'],
  [14, 'चौदह चौदा', 'chaudah chaudha chauda'],
  [15, 'पंद्रह पन्द्रह पंदरह', 'pandrah pandraah pandra pandrha'],
  [16, 'सोलह सोला', 'solah sola'],
  [17, 'सत्रह सतरह', 'satrah satarah satra'],
  [18, 'अठारह अट्ठारह अठारा', 'atharah athaarah athara athrah'],
  [19, 'उन्नीस उन्निस', 'unnis unnees unnis unis'],
  [20, 'बीस', 'bees bis'],
  [21, 'इक्कीस इकीस', 'ikkis ikis ikkees'],
  [22, 'बाईस बाइस', 'baais baaees bais baees'],
  [23, 'तेईस तेइस', 'teis teees tais'],
  [24, 'चौबीस', 'chaubis chaubees'],
  [25, 'पच्चीस पचीस', 'pachchis pachis pachchees pacchis'],
  [26, 'छब्बीस छबीस', 'chhabbis chabbis chhabbees'],
  [27, 'सत्ताईस सत्ताइस सत्ताईश', 'sattaais sattais sataais satais'],
  [28, 'अट्ठाईस अठाईस अट्ठाइस', 'atthaais athaais atthais athais'],
  [29, 'उनतीस उन्तीस', 'untis unatis untees unatees'],
  [30, 'तीस', 'tees tis'],
  [31, 'इकतीस इकत्तीस', 'iktis ikattis iktees'],
  [32, 'बत्तीस', 'battis battees'],
  [33, 'तैंतीस तेंतीस', 'taintis tentis taitis'],
  [34, 'चौंतीस चौतीस', 'chauntis chautis'],
  [35, 'पैंतीस पेंतीस', 'paintis pentis paitis'],
  [36, 'छत्तीस', 'chhattis chattis chhattees'],
  [37, 'सैंतीस सेंतीस', 'saintis sentis'],
  [38, 'अड़तीस अड़तिस', 'adtis artis adhtis adatis'],
  [39, 'उनतालीस उन्तालीस उनचालीस', 'untalis unchalis untaalis'],
  [40, 'चालीस', 'chalis chaalis chaleesh'],
  [41, 'इकतालीस इकतालिस', 'iktalis iktaalis'],
  [42, 'बयालीस बियालीस', 'bayalis byalis bayaalis'],
  [43, 'तैंतालीस तिरतालीस', 'taintalis tentalis tirtalis'],
  [44, 'चवालीस चौवालीस', 'chavalis chauvalis chaumalis chavaalis'],
  [45, 'पैंतालीस पेंतालीस', 'paintalis pentalis paitalis'],
  [46, 'छियालीस छयालीस', 'chhiyalis chhayalis chiyalis'],
  [47, 'सैंतालीस सेंतालीस', 'saintalis sentalis'],
  [48, 'अड़तालीस अठतालीस', 'adtalis athtalis artalis'],
  [49, 'उनचास उन्चास', 'unchas unnchas unachas'],
  [50, 'पचास', 'pachas pachaas'],
  [51, 'इक्यावन इक्यावान', 'ikyavan ikkyavan ikyaavan'],
  [52, 'बावन', 'bavan baavan'],
  [53, 'तिरपन तिरेपन तिरपण', 'tirpan tirepan tirapan'],
  [54, 'चौवन चौअन', 'chauvan chauvan chaun'],
  [55, 'पचपन', 'pachpan pachpana'],
  [56, 'छप्पन छपन', 'chhappan chappan chhapan'],
  [57, 'सत्तावन सतावन', 'sattavan satavan sattaavan'],
  [58, 'अट्ठावन अठावन', 'atthavan athavan atthaavan'],
  [59, 'उनसठ उनसाठ', 'unsath unsaath unasath'],
  [60, 'साठ', 'saath sath'],
  [61, 'इकसठ इकसट', 'iksath iksat'],
  [62, 'बासठ बासट', 'baasath basath'],
  [63, 'तिरसठ तिरेसठ', 'tirsath tiresath tirasath'],
  [64, 'चौंसठ चौसठ', 'chausath chaunsath'],
  [65, 'पैंसठ पैसठ', 'painsath paisath'],
  [66, 'छियासठ छासठ', 'chhiyasath chhasath chiyasath'],
  [67, 'सड़सठ सरसठ', 'sadsath sarsath'],
  [68, 'अड़सठ अरसठ', 'adsath arsath'],
  [69, 'उनहत्तर उनत्तर', 'unhattar unhatar unattar'],
  [70, 'सत्तर', 'sattar satar'],
  [71, 'इकहत्तर इकत्तर', 'ikhattar ikahattar ikattar'],
  [72, 'बहत्तर बहतर', 'bahattar bahatar'],
  [73, 'तिहत्तर तिहतर', 'tihattar tihatar'],
  [74, 'चौहत्तर चौहतर', 'chauhattar chauhatar'],
  [75, 'पचहत्तर पचत्तर', 'pachhattar pachattar pachhatar'],
  [76, 'छिहत्तर छिहतर', 'chhihattar chihattar chhihatar'],
  [77, 'सतहत्तर सतत्तर', 'satahattar satattar sathattar'],
  [78, 'अठहत्तर अठत्तर', 'athahattar athattar athhattar'],
  [79, 'उनासी उन्यासी उनयासी', 'unasi unyasi unnasi'],
  [80, 'अस्सी असी', 'assi asi'],
  [81, 'इक्यासी इक्यासि', 'ikyasi ikkyasi'],
  [82, 'बयासी बयासि', 'bayasi byasi'],
  [83, 'तिरासी तिरासि', 'tirasi tiraasi'],
  [84, 'चौरासी चौरासि', 'chaurasi chaurashi'],
  [85, 'पचासी', 'pachasi pachaasi'],
  [86, 'छियासी छयासी', 'chhiyasi chiyasi chhayasi'],
  [87, 'सत्तासी सतासी', 'sattasi satasi'],
  [88, 'अट्ठासी अठासी', 'atthasi athasi'],
  [89, 'नवासी नवासि', 'navasi nawasi'],
  [90, 'नब्बे नब्बै नब्बे', 'nabbe nabbai nabbay nabe'],
  [91, 'इक्यानवे इक्यानबे', 'ikyanve ikyaanve ikyanbe'],
  [92, 'बानवे बानबे', 'baanve banve baanbe'],
  [93, 'तिरानवे तिरानबे', 'tiraanve tiranve tiranbe'],
  [94, 'चौरानवे चौरानबे', 'chauranve chauraanve chauranbe'],
  [95, 'पचानवे पंचानवे', 'pachanve pachaanve panchanve'],
  [96, 'छियानवे छयानवे', 'chhiyanve chiyanve chhayanve'],
  [97, 'सत्तानवे सत्तानबे', 'sattanve sattaanve satanve'],
  [98, 'अट्ठानवे अठानवे', 'atthanve athanve'],
  [99, 'निन्यानवे निन्यानबे', 'ninyanve ninaanve ninnanve'],
];

/** English 0..19 and tens. */
const ENGLISH_UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
};
const ENGLISH_TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

/** Multipliers. */
const MULTIPLIERS: Array<[number, string, string]> = [
  [100, 'सौ सो सैकड़ा', 'sau sao hundred sou'],
  [1000, 'हज़ार हजार हज़ारा हजारा', 'hazaar hazar hajar hajaar thousand'],
  [100000, 'लाख लाखा', 'lakh lac lakhs lacs'],
  [10000000, 'करोड़ करोड', 'crore karod karor'],
];

/** Fraction words. dedh/dhai act as atoms (1.5, 2.5). saadhe/paune/sawa modify the next atom. */
const ATOM_FRACTIONS: Array<[number, string, string]> = [
  [1.5, 'डेढ़ डेढ', 'dedh derh dhedh'],
  [2.5, 'ढाई अढ़ाई ढ़ाई अढाई', 'dhai dhaai adhai'],
];
const MODIFIERS: Array<['plusHalf' | 'minusQuarter' | 'plusQuarter', string, string]> = [
  ['plusHalf', 'साढ़े साढे साडे सादे', 'saadhe sadhe saade sade'],
  ['minusQuarter', 'पौने पौन पोने', 'paune paun poune pone'],
  ['plusQuarter', 'सवा', 'sawa sava'],
];

type Kind = 'atom' | 'multiplier' | 'modifier';
interface Word {
  kind: Kind;
  value: number;
  mod?: 'plusHalf' | 'minusQuarter' | 'plusQuarter';
  /** english tens (twenty..ninety) may take a following english unit: "twenty five". */
  engTens?: boolean;
  engUnit?: boolean;
  /** "n hundred" written as one word (Marathi दोनशे, Bengali পাঁচশো, Kannada ಐನೂರು): value already includes the hundreds. */
  hundreds?: boolean;
}

const WORDS = new Map<string, Word>();

function add(keys: string, w: Word) {
  for (const k of keys.split(/\s+/).filter(Boolean)) {
    const c = canon(k);
    if (!WORDS.has(c)) WORDS.set(c, w);
  }
}

for (const [v, dev, rom] of HINDI_TABLE) add(`${dev} ${rom}`, { kind: 'atom', value: v });
for (const [k, v] of Object.entries(ENGLISH_UNITS)) add(k, { kind: 'atom', value: v, engUnit: v >= 1 && v <= 9 });
for (const [k, v] of Object.entries(ENGLISH_TENS)) add(k, { kind: 'atom', value: v, engTens: true });
for (const [v, dev, rom] of MULTIPLIERS) add(`${dev} ${rom}`, { kind: 'multiplier', value: v });
for (const [v, dev, rom] of ATOM_FRACTIONS) add(`${dev} ${rom}`, { kind: 'atom', value: v });
for (const [m, dev, rom] of MODIFIERS) add(`${dev} ${rom}`, { kind: 'modifier', value: 0, mod: m });

// Marathi, Bengali and Kannada (native script). Hindi spellings were added first and win on a clash.
for (const [v, w] of MARATHI_TABLE) add(w, { kind: 'atom', value: v });
for (const [v, w] of BENGALI_TABLE) add(w, { kind: 'atom', value: v });
for (const [v, w] of KANNADA_TABLE) add(w, { kind: 'atom', value: v });
for (const [v, w] of [...MARATHI_MULTIPLIERS, ...BENGALI_MULTIPLIERS, ...KANNADA_MULTIPLIERS]) add(w, { kind: 'multiplier', value: v });
for (const [v, w] of [...MARATHI_HUNDREDS, ...BENGALI_HUNDREDS, ...KANNADA_HUNDREDS]) {
  add(w, { kind: 'atom', value: v, hundreds: true });
}
for (const [v, w] of [...MARATHI_FRACTIONS, ...BENGALI_FRACTIONS, ...KANNADA_FRACTIONS]) add(w, { kind: 'atom', value: v });
for (const m of [MARATHI_MODIFIERS, BENGALI_MODIFIERS]) {
  add(m.plusHalf, { kind: 'modifier', value: 0, mod: 'plusHalf' });
  add(m.minusQuarter, { kind: 'modifier', value: 0, mod: 'minusQuarter' });
  add(m.plusQuarter, { kind: 'modifier', value: 0, mod: 'plusQuarter' });
}

// Language packs (src/lib/lang/packs). Added last, so a pack can never change what an existing word means.
for (const p of EXTRA_PACKS) {
  const n = p.numbers;
  for (const [v, w] of n.table) {
    // tensThenUnit: the tens and units compose like English "twenty five" ("ఇరవై ఐదు")
    const flags = n.tensThenUnit ? { engTens: v >= 20 && v <= 90 && v % 10 === 0, engUnit: v >= 1 && v <= 9 } : {};
    add(w, { kind: 'atom', value: v, ...flags });
  }
  for (const [v, w] of n.multipliers) add(w, { kind: 'multiplier', value: v });
  for (const [v, w] of n.hundreds) add(w, { kind: 'atom', value: v, hundreds: true });
  for (const [v, w] of n.fractions) add(w, { kind: 'atom', value: v });
  for (const mod of ['plusHalf', 'minusQuarter', 'plusQuarter'] as const) {
    const w = n.modifiers?.[mod];
    if (w) add(w, { kind: 'modifier', value: 0, mod });
  }
}

// Hindi roman spellings that collide after canon() are resolved by the first writer. Make sure that the
// ambiguous ones are right: "sat"(7) vs "sath"(60) differ; "tin"(3) vs "tis"(30) differ; "no"(9) is kept
// because "nau" is canon "nau" and "no" is rare as English "no" inside an amount phrase.
WORDS.delete(canon('no')); // "no" is English 'reject' far more often than the number 9.
WORDS.delete(canon('नो'));
// "सो" / "so" is a filler ("so, 100 bachat") but also how STT often writes "सौ" after a number ("paanch so").
// They are NOT in the table; findNumbers() reads them as "sau" only right after a number word, see weakHundred().
WORDS.delete(canon('सो'));
WORDS.delete(canon('sao'));
WORDS.delete(canon('sou'));
const WEAK_HUNDRED = new Set([canon('सो'), canon('sao'), canon('sou'), canon('so')]);
const SAU = canon('sau');

/** Tokens with "so"/"sao" turned into "sau" when they directly follow a number WORD (paanch so -> paanch sau). */
function weakHundred(tokens: string[]): string[] {
  return tokens.map((t, i) => {
    if (!WEAK_HUNDRED.has(t) || i === 0) return t;
    const prev = WORDS.get(tokens[i - 1]);
    return prev && prev.kind === 'atom' && !prev.hundreds ? SAU : t;
  });
}
// 'do' is both "two" and "give"; keep it as 2 (Hindi speakers say "do sau"). A bare "do" is harmless
// because the parser needs a category keyword next to it before it becomes money.

/** Is this canonical token a number-ish token (digit or number word)? */
export function isNumberToken(tok: string): boolean {
  return /^\d+(\.\d+)?$/.test(tok) || WORDS.has(tok);
}

/** Largest amount the parser will return: 100 crore rupees. Anything bigger is read as "amount not clear". */
export const MAX_AMOUNT = 1_000_000_000;

export interface NumberSpan {
  value: number;
  /** token indices, end exclusive */
  start: number;
  end: number;
  /** false when the spoken fraction left a non-integer (e.g. "saadhe teen" with no multiplier) */
  integer: boolean;
}

/**
 * Walk tokens and return every number found, left to right, as spans.
 * Grammar (Indian system), greedy:
 *   number := term* [atom]
 *   term   := [coef] multiplier        // "paanch sau", "ढाई हज़ार", "sau" alone = 100
 * with multipliers strictly decreasing inside one number, and two plain atoms in a row starting a new
 * number ("100 500" is two numbers, "twenty five" is one).
 */
export function findNumbers(rawTokens: string[]): NumberSpan[] {
  const tokens = weakHundred(rawTokens);
  const spans: NumberSpan[] = [];
  let i = 0;
  while (i < tokens.length) {
    const span = readNumber(tokens, i);
    if (span) {
      spans.push(span);
      i = span.end;
    } else {
      i++;
    }
  }
  return spans;
}

/**
 * findNumbers for an ENTRY phrase. A lone spoken "do"/"दो" is far more often the verb "give" (kisht do, likh do)
 * than two rupees, so it is not an amount here. A real two comes as a digit, or inside a bigger number (do sau,
 * do hazaar), both of which are kept. (The cash question and the keypad use plain findNumbers.)
 */
export function findEntryNumbers(tokens: string[]): NumberSpan[] {
  return findNumbers(tokens).filter(
    (s) => !(s.end - s.start === 1 && s.value === 2 && (tokens[s.start] === 'do' || tokens[s.start] === 'दो')),
  );
}

function readNumber(tokens: string[], from: number): NumberSpan | null {
  let total = 0;
  let current = 0;
  let sawAny = false;
  let lastAtom = false; // the previous token was a plain atom (no multiplier consumed it yet)
  let lastAtomWasEngTens = false;
  let minMult = Infinity;
  // state right after the last multiplier; used to give back a trailing coefficient on a violation
  let snap: { total: number; current: number; end: number; minMult: number } | null = null;
  let pendingMod: Word['mod'] | null = null;
  let i = from;
  let end = from;

  for (; i < tokens.length; i++) {
    const tok = tokens[i];
    const isDigits = /^\d+(\.\d+)?$/.test(tok);
    const w = isDigits ? ({ kind: 'atom', value: parseFloat(tok) } as Word) : WORDS.get(tok);
    if (!w) break;

    if (w.kind === 'modifier') {
      if (lastAtom || pendingMod) break; // "paanch saadhe" is not a number continuation
      // a modifier must be followed by an atom or multiplier ("sawa sau")
      const next = tokens[i + 1] !== undefined ? WORDS.get(tokens[i + 1]) || (/^\d+(\.\d+)?$/.test(tokens[i + 1]) ? ({ kind: 'atom', value: 0 } as Word) : undefined) : undefined;
      if (!next) break;
      if (next.kind === 'multiplier') {
        // "sawa sau" = 1.25 * 100 = 125, "saadhe sau" is unusual but handled as 1.5 * 100
        const base = w.mod === 'plusQuarter' ? 1.25 : w.mod === 'plusHalf' ? 1.5 : 0.75;
        current += base;
        lastAtom = true;
        sawAny = true;
        end = i + 1;
        continue;
      }
      pendingMod = w.mod;
      continue;
    }

    if (w.kind === 'atom' && w.hundreds) {
      // "paanchso" / ಐನೂರು: a whole hundreds group. It may follow thousands, never another plain atom.
      if (lastAtom || current >= 100) break;
      let v = w.value;
      if (pendingMod) {
        v += (pendingMod === 'plusHalf' ? 50 : pendingMod === 'plusQuarter' ? 25 : -25);
        pendingMod = null;
      }
      current += v;
      lastAtom = false;
      lastAtomWasEngTens = false;
      sawAny = true;
      end = i + 1;
      snap = { total, current, end, minMult };
      continue;
    }

    if (w.kind === 'atom') {
      let v = w.value;
      if (lastAtom) {
        // English "twenty five": tens followed by a single-digit english unit.
        // Only the tens part is looked at, so "five hundred twenty five" is 525 (it used to stop at 520).
        if (lastAtomWasEngTens && w.engUnit && current % 10 === 0 && current % 100 >= 20) {
          current += v;
          lastAtom = false; // a unit closes the number
          lastAtomWasEngTens = false;
          end = i + 1;
          continue;
        }
        break; // two plain atoms in a row: a new number starts here
      }
      if (pendingMod) {
        v += pendingMod === 'plusHalf' ? 0.5 : pendingMod === 'plusQuarter' ? 0.25 : -0.25;
        pendingMod = null;
      }
      current += v;
      lastAtom = true;
      lastAtomWasEngTens = !!w.engTens;
      sawAny = true;
      end = i + 1;
      continue;
    }

    // multiplier
    if (w.value === 100) {
      if (current >= 100) {
        if (snap) ({ total, current, end, minMult } = snap); // "paanch sau do sau": the second sau starts a new number
        break;
      }
      current = (current || 1) * 100;
    } else {
      if (w.value >= minMult) {
        if (snap) ({ total, current, end, minMult } = snap); // "paanch hazaar do lakh" is two numbers
        break;
      }
      const coef = current || 1;
      total += coef * w.value;
      current = 0;
      minMult = w.value;
    }
    lastAtom = false;
    lastAtomWasEngTens = false;
    sawAny = true;
    end = i + 1;
    snap = { total, current, end, minMult };
  }

  if (!sawAny || end === from) return null;
  // A leading multiplier after a hundred ("sau") sets minMult only for >100 multipliers; fine.
  const value = round6(total + current);
  // Above MAX_AMOUNT the value is not a believable rupee amount (and past 2^53 it is not even exact): treat as unclear.
  return { value, start: from, end, integer: Number.isInteger(value) && value <= MAX_AMOUNT };
}

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

/**
 * Parse a whole string as ONE amount (used for the cash question and the keypad). Returns the first
 * number found, or null. "do hazaar paanch sau", "2,500", "₹ 2500", "dhai hazaar" -> 2500.
 */
export function parseNumberWords(text: string): NumberSpan | null {
  const spans = findNumbers(tokenize(text));
  return spans.length ? spans[0] : null;
}

/** Convenience: integer value of the first number in `text`, or null. */
export function parseAmount(text: string): number | null {
  const s = parseNumberWords(text);
  if (!s || !s.integer) return null;
  return s.value;
}
