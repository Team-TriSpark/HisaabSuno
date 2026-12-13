/**
 * Malayalam (ml). Copied from the Telugu model pack (te.ts), see docs/ADDING_A_LANGUAGE.md.
 *
 * Status: synthetic-only. Written from standard Malayalam and checked against Sarvam's own Malayalam speech and
 * transcripts (scripts/bench/phrases-ml.json), not yet by a native speaker.
 *
 * Rule for every table here: a spelling that is missing only makes the app ask again; a spelling with the wrong
 * value or meaning puts a wrong amount in front of a member. When unsure, leave it out.
 *
 * Left out on purpose: "കഴിഞ്ഞു" as an end-of-meeting word (it also ends ordinary sentences: "paid, done"), the
 * one-word thousands (രണ്ടായിരം, അയ്യായിരം: plumbing takes only 100..999 there), and any tens+unit spelling not generated from TENS below.
 */
import { firstNameIn, type LangPack, type NumberRow } from '../pack';

const RANGE: [number, number] = [0x0d00, 0x0d7f];

/**
 * One canonical form per token. Chillu letters (ൻ ർ ൽ ൾ ൺ) are folded to consonant + virama, which is how older
 * text and some speech-to-text write them; the zero-width joiners that sometimes follow are dropped. Applied to the
 * tables and to the input alike, so both spellings match.
 */
function normalizeMl(s: string): string {
  return s
    .replace(/‍|‌/g, '')
    .replace(/ൺ/g, 'ണ്') // ൺ
    .replace(/ൻ/g, 'ന്') // ൻ
    .replace(/ർ/g, 'ര്') // ർ
    .replace(/ൽ/g, 'ല്') // ൽ
    .replace(/ൾ/g, 'ള്') // ൾ
    .normalize('NFC');
}

/** Each word, plus the same word with its final virama written as the vowel sign u (ഒന്ന് / ഒന്നു). */
function withU(words: string): string {
  const out: string[] = [];
  for (const w of words.split(/\s+/).filter(Boolean)) {
    out.push(w);
    const n = normalizeMl(w);
    if (n.endsWith('്')) out.push(n.slice(0, -1) + 'ു');
  }
  return [...new Set(out)].join(' ');
}

// ---- numbers -------------------------------------------------------------------------------------------------------
/** 0..19, each spelled on its own. */
const SMALL: NumberRow[] = [
  [0, 'പൂജ്യം'],
  [1, 'ഒന്ന് ഒരു'],
  [2, 'രണ്ട്'],
  [3, 'മൂന്ന്'],
  [4, 'നാല്'],
  [5, 'അഞ്ച്'],
  [6, 'ആറ്'],
  [7, 'ഏഴ്'],
  [8, 'എട്ട്'],
  [9, 'ഒമ്പത് ഒൻപത്'],
  [10, 'പത്ത്'],
  [11, 'പതിനൊന്ന്'],
  [12, 'പന്ത്രണ്ട്'],
  [13, 'പതിമൂന്ന്'],
  [14, 'പതിനാല്'],
  [15, 'പതിനഞ്ച്'],
  [16, 'പതിനാറ്'],
  [17, 'പതിനേഴ്'],
  [18, 'പതിനെട്ട്'],
  [19, 'പത്തൊമ്പത് പത്തൊൻപത്'],
];

/** [value, alone, stem before a joined unit (ends in ി), stem before a vowel unit (no ി)]. */
const TENS: Array<[number, string, string, string]> = [
  [20, 'ഇരുപത്', 'ഇരുപത്തി', 'ഇരുപത്ത'],
  [30, 'മുപ്പത്', 'മുപ്പത്തി', 'മുപ്പത്ത'],
  [40, 'നാല്പത് നാൽപത്', 'നാല്പത്തി നാൽപത്തി', 'നാല്പത്ത നാൽപത്ത'],
  [50, 'അമ്പത്', 'അമ്പത്തി', 'അമ്പത്ത'],
  [60, 'അറുപത്', 'അറുപത്തി', 'അറുപത്ത'],
  [70, 'എഴുപത്', 'എഴുപത്തി', 'എഴുപത്ത'],
  [80, 'എൺപത്', 'എൺപത്തി', 'എൺപത്ത'],
  [90, 'തൊണ്ണൂറ്', 'തൊണ്ണൂറ്റി', 'തൊണ്ണൂറ്റ'],
];

/** Units that start with a consonant join whole after "-ത്തി": ഇരുപത്തിരണ്ട്. */
const CONSONANT_UNITS: Array<[number, string]> = [
  [2, 'രണ്ട്'],
  [3, 'മൂന്ന്'],
  [4, 'നാല്'],
];
/**
 * Units that start with a vowel join as a sign: after "-ത്തി" a y glide (ഇരുപത്തിയഞ്ച്), after "-ത്ത" the bare
 * vowel sign (ഇരുപത്തഞ്ച്). [value, vowel sign (none for അ), rest of the word].
 */
const VOWEL_UNITS: Array<[number, string, string]> = [
  [1, 'ൊ', 'ന്ന്'],
  [5, '', 'ഞ്ച്'],
  [6, 'ാ', 'റ്'],
  [7, 'േ', 'ഴ്'],
  [8, 'െ', 'ട്ട്'],
  [9, 'ൊ', 'മ്പത്'],
  [9, 'ൊ', 'ൻപത്'],
];

function compounds(): NumberRow[] {
  const rows = new Map<number, string[]>();
  const push = (v: number, w: string) => rows.set(v, [...(rows.get(v) ?? []), w]);
  for (const [tv, , withI, short] of TENS) {
    const stemsI = withI.split(' ');
    const stemsShort = short.split(' ');
    for (const [uv, w] of CONSONANT_UNITS) for (const s of stemsI) push(tv + uv, s + w);
    for (const [uv, sign, rest] of VOWEL_UNITS) {
      for (const s of stemsI) push(tv + uv, s + 'യ' + sign + rest);
      for (const s of stemsShort) push(tv + uv, s + sign + rest);
    }
  }
  return [...rows].map(([v, ws]) => [v, withU(ws.join(' '))]);
}

const TABLE: NumberRow[] = [
  ...SMALL.map(([v, w]): NumberRow => [v, withU(w)]),
  ...TENS.map(([v, alone]): NumberRow => [v, withU(alone)]),
  ...compounds(),
];

export const ml: LangPack = {
  code: 'ml',
  bcp47: 'ml-IN',
  names: { native: 'മലയാളം', en: 'Malayalam' },
  status: 'synthetic-only',
  script: {
    name: 'Malayalam',
    range: RANGE,
    digits: '൦൧൨൩൪൫൬൭൮൯',
    normalize: normalizeMl,
  },
  numbers: {
    table: TABLE,
    multipliers: [
      // നൂറ്റി before another number: "നൂറ്റി അമ്പത്" = 150
      [100, withU('നൂറ് നൂറ്റി')],
      [1000, 'ആയിരം ആയിരത്തി'],
      [100000, 'ലക്ഷം ലക്ഷത്തി'],
      [10000000, 'കോടി'],
    ],
    // one-word hundreds; the "-ത്തി" forms combine with what follows. One-word thousands (രണ്ടായിരം = 2000) cannot be expressed: hundreds must be 100..999
    hundreds: [
      [200, withU('ഇരുനൂറ് ഇരുന്നൂറ് ഇരുനൂറ്റി ഇരുന്നൂറ്റി')],
      [300, withU('മുന്നൂറ് മുന്നൂറ്റി')],
      [400, withU('നാനൂറ് നാനൂറ്റി')],
      [500, withU('അഞ്ഞൂറ് അഞ്ഞൂറ്റി')],
      [600, withU('അറുനൂറ് അറുന്നൂറ് അറുനൂറ്റി അറുന്നൂറ്റി')],
      [700, withU('എഴുനൂറ് എഴുന്നൂറ് എഴുനൂറ്റി എഴുന്നൂറ്റി')],
      [800, withU('എണ്ണൂറ് എണ്ണൂറ്റി')],
      [900, 'തൊള്ളായിരം തൊള്ളായിരത്തി'],
    ],
    fractions: [
      [0.5, 'അര'],
      [1.5, 'ഒന്നര'],
      [2.5, 'രണ്ടര'],
      [3.5, 'മൂന്നര'],
      [4.5, 'നാലര'],
      [5.5, 'അഞ്ചര'],
      [6.5, 'ആറര'],
      [7.5, 'ഏഴര'],
      [8.5, 'എട്ടര'],
      [9.5, 'ഒമ്പതര'],
    ],
  },
  words: {
    // "-ഉം" = "and/also": "നൂറ് സമ്പാദ്യവും അഞ്ഞൂറ് തവണയും"
    savings: 'സമ്പാദ്യം സമ്പാദ്യമായി സമ്പാദ്യവും ലഘുസമ്പാദ്യം ലഘുസമ്പാദ്യമായി ലഘുസമ്പാദ്യവും നിക്ഷേപം നിക്ഷേപമായി നിക്ഷേപവും സേവിംഗ്സ് സേവിങ്സ്',
    instalment: 'തവണ തവണയായി തവണയും തവണകൾ ഗഡു ഗഡുവായി ഗഡുവും ഗഡുക്കൾ ഇഎംഐ ഈഎംഐ',
    interest: 'പലിശ പലിശയായി പലിശയും പലിശയ്ക്ക് ഇന്റരസ്റ്റ്',
    fine: 'പിഴ പിഴയായി പിഴയും പിഴയ്ക്ക് ഫൈൻ പെനാൽറ്റി',
    loan: 'വായ്പ വായ്പയായി വായ്പയും വായ്പയ്ക്ക് കടം കടമായി ലോൺ ലോണായി ലോണിന്',
    request: 'വേണം വേണമെന്ന് ചോദിച്ചു ചോദിക്കുന്നു ആവശ്യം ആവശ്യമുണ്ട്',
    confirm: 'അതെ ശരി ശരിയാണ് ഓക്കെ ഓകെ ഒക്കെ ഉവ്വ്',
    reject: 'ഇല്ല വേണ്ട തെറ്റ് തെറ്റാണ് ശരിയല്ല അല്ല',
    negation: 'ഇല്ല വേണ്ട അല്ല',
    next: 'അടുത്ത അടുത്തത് നെക്സ്റ്റ്',
    back: 'മുമ്പത്തെ പിന്നോട്ട് പിന്നിലേക്ക് ബാക്ക്',
    endVerbs: 'അവസാനിച്ചു അവസാനിപ്പിക്കുക അവസാനിപ്പിക്കൂ തീർന്നു പൂർത്തിയായി',
    meeting: 'മീറ്റിംഗ് മീറ്റിങ് യോഗം',
    commandFillers: 'അംഗം അംഗങ്ങൾ ദയവായി ചെയ്യൂ ചെയ്യുക',
    absent: 'വന്നില്ല വന്നിട്ടില്ല ഹാജരില്ല ഹാജരായില്ല ആബ്സന്റ്',
    stop: [
      'രൂപ രൂപയുടെ രൂപയാണ് രൂ',
      'ഇന്ന് ഇന്നത്തെ ഇപ്പോൾ',
      'അടച്ചു അടച്ചത് തന്നു കൊടുത്തു നൽകി നിക്ഷേപിച്ചു',
      'കൂടാതെ പിന്നെ ഉം മാത്രം ആകെ ആണ്',
      'ചേച്ചി ചേച്ചിയുടെ ചേച്ചിക്ക് അമ്മ അവർ അവൾ',
    ].join(' '),
    voteApprove: 'അനുവദിച്ചു അനുവദിക്കുന്നു അംഗീകരിച്ചു അംഗീകരിക്കുന്നു അനുമതി',
    voteReject: 'നിരസിച്ചു നിരസിക്കുന്നു നിരാകരിച്ചു അനുവദിച്ചില്ല',
    home: {
      start: 'തുടങ്ങുക തുടങ്ങൂ തുടങ്ങാം ആരംഭിക്കുക ആരംഭിക്കൂ സ്റ്റാർട്ട്',
      newWord: 'പുതിയ പുതിയത്',
      add: 'ചേർക്കുക ചേർക്കൂ ചേർക്കാം',
      member: 'അംഗം അംഗത്തെ അംഗങ്ങൾ മെമ്പർ',
      passbook: 'പാസ്ബുക്ക്',
      score: 'സ്കോർ ഗ്രേഡ്',
      register: 'രജിസ്റ്റർ',
      howMuch: 'എത്ര എത്രയാണ് എത്രയുണ്ട്',
      today: 'ഇന്ന് ഇന്നത്തെ',
      total: 'ആകെ മൊത്തം',
      collect: 'പിരിവ് പിരിച്ചത്',
      group: 'സംഘം ഗ്രൂപ്പ്',
      balance: 'കണക്ക് ബാലൻസ്',
      remaining: 'ബാക്കി കുടിശ്ശിക കുടിശിക',
      who: 'ആരുടെ ആർക്ക് ആര് ആരാണ്',
      entry: 'എൻട്രി',
      filler: 'കാണിക്കുക കാണിക്കൂ പറയൂ പറയുക തുറക്കുക തുറക്കൂ ദയവായി ചെയ്യൂ',
      nameEnd: 'ചേച്ചി ചേച്ചിയുടെ ചേച്ചിക്ക് കൂടാതെ',
    },
  },
  readback: {
    rupee: 'രൂപ',
    savings: 'സമ്പാദ്യം',
    instalment: 'തവണ',
    interest: 'പലിശ',
    fine: 'പിഴ',
    and: 'കൂടാതെ',
    honorific: 'ചേച്ചി',
    question: 'ശരിയാണോ?',
    name: (m) => `${firstNameIn(m, RANGE)} ചേച്ചി`,
    deposit: (name, parts) => `${name}, ഇന്ന് ${parts} അടച്ചു.`,
    noDeposit: (name) => `${name}, ഇന്ന് ഒന്നും അടച്ചില്ല.`,
    loanRequest: (amt) => `നിങ്ങൾ ${amt} രൂപ വായ്പ ചോദിച്ചു.`,
    balances: (s, l, lt) =>
      l > 0
        ? `ഇപ്പോൾ നിങ്ങളുടെ ആകെ സമ്പാദ്യം ${s} രൂപ, ബാക്കി വായ്പ ${lt} രൂപ.`
        : `ഇപ്പോൾ നിങ്ങളുടെ ആകെ സമ്പാദ്യം ${s} രൂപ, വായ്പ ബാക്കിയില്ല.`,
    absent: (name) => `${name} ഇന്ന് വന്നില്ല.`,
    warnings: {
      instalment_differs: (p) => `സാധാരണ തവണ ${p.usual} രൂപയാണ്.`,
      instalment_exceeds_loan: (p) => `തവണ ബാക്കിയുള്ള വായ്പയായ ${p.loanLeft} രൂപയേക്കാൾ കൂടുതലാണ്.`,
      savings_differs: (p) => `ആഴ്ചയിലെ സമ്പാദ്യം ${p.weekly} രൂപയാണ്.`,
      not_said: (p) => (p.what === 'both' ? 'സമ്പാദ്യവും തവണയും പറഞ്ഞില്ല.' : p.what === 'savings' ? 'സമ്പാദ്യം പറഞ്ഞില്ല.' : 'തവണ പറഞ്ഞില്ല.'),
      instalment_no_loan: () => 'ഇവർക്ക് വായ്പ ബാക്കിയില്ല, എങ്കിലും തവണ രേഖപ്പെടുത്തുന്നു.',
      already_entered: () => 'ഈ മീറ്റിംഗിൽ ഇവരുടെ എൻട്രി നേരത്തേ ഉണ്ട്, പുതിയത് പഴയതിന് പകരമാകും.',
      big_amount: (p) => `${p.amount} രൂപ വലിയ തുകയാണ്, ദയവായി ഒന്നുകൂടി നോക്കുക.`,
      unknown_name: (p) => `'${p.heard}' എന്ന പേര് പട്ടികയിൽ കണ്ടില്ല, ഇപ്പോഴത്തെ അംഗത്തിന്റെ എൻട്രിയായി എടുത്തു.`,
      multiple_members: () => 'ഒരു സമയം ഒരു അംഗത്തിന്റെ എൻട്രി മാത്രം പറയുക.',
      non_integer: () => 'തുക വ്യക്തമായി കേട്ടില്ല.',
      duplicate_field: () => 'ഒരേ കാര്യം രണ്ടുതവണ കേട്ടു, അവസാനത്തെ തുക എടുത്തു.',
      loan_request_no_amount: () => 'വായ്പയുടെ തുക കേട്ടില്ല.',
      extra_amount: (p) => `${p.amount} രൂപ ഒന്നിലും ചേർത്തില്ല, വിട്ടുകളഞ്ഞു.`,
    },
  },
  answers: {
    savings: (n, s) => `${n}, നിങ്ങളുടെ ആകെ സമ്പാദ്യം ${s} രൂപയാണ്.`,
    loan: (n, l, left) => (left > 0 ? `${n}, നിങ്ങളുടെ ബാക്കി വായ്പ ${l} രൂപയാണ്.` : `${n}, നിങ്ങൾക്ക് വായ്പ ബാക്കിയില്ല.`),
  },
  vote: {
    question: (n, a) => `${n} ${a} രൂപ വായ്പ ചോദിച്ചു. അനുവദിക്കട്ടെ?`,
    approved: (n, a) => `${n} ചോദിച്ച ${a} രൂപ വായ്പ അനുവദിച്ചു.`,
    rejected: (n, a) => `${n} ചോദിച്ച ${a} രൂപ വായ്പ നിരസിച്ചു.`,
    unclear: 'മനസ്സിലായില്ല. അനുവദിച്ചു അല്ലെങ്കിൽ വേണ്ട എന്ന് പറയുക.',
  },
  hints: ['സമ്പാദ്യം', 'തവണ', 'പലിശ', 'പിഴ', 'വായ്പ', 'രൂപ', 'വന്നില്ല', 'അതെ', 'ഇല്ല', 'അടുത്ത'],
  voice: {},
};
