/**
 * Tamil (ta). Copied from the Telugu model pack (docs/ADDING_A_LANGUAGE.md).
 *
 * Status: synthetic-only. Written from standard Tamil and checked against Sarvam's own Tamil speech and transcripts
 * (scripts/bench/phrases-ta.json, scripts/bench/numbers-roundtrip.mjs), not yet by a native speaker.
 *
 * Rule for every table here: a spelling that is missing only makes the app ask again; a spelling with the wrong
 * value or meaning puts a wrong amount in front of a member. When unsure, leave it out.
 */
import { firstNameIn, type LangPack, type NumberRow } from '../pack';

const RANGE: [number, number] = [0x0b80, 0x0bff];

// ---- numbers -------------------------------------------------------------------------------------------------------

const TENS: NumberRow[] = [
  [20, 'இருபது'],
  [30, 'முப்பது'],
  [40, 'நாற்பது நாப்பது'],
  [50, 'ஐம்பது அம்பது'],
  [60, 'அறுபது'],
  [70, 'எழுபது'],
  [80, 'எண்பது'],
  [90, 'தொண்ணூறு'],
];
/**
 * The combining stems Tamil puts before a unit ("இருபத்து"). Used only to build the one-word compounds below; they are
 * not number words by themselves (the by-ear check heard the bare stems நாப்பத்து as 43 and எழுபத்து as 73).
 */
const STEMS: NumberRow[] = [
  [20, 'இருபத்து'],
  [30, 'முப்பத்து'],
  [40, 'நாற்பத்து நாப்பத்து'],
  [50, 'ஐம்பத்து அம்பத்து'],
  [60, 'அறுபத்து'],
  [70, 'எழுபத்து'],
  [80, 'எண்பத்து'],
  [90, 'தொண்ணூற்று'],
];

const U_SIGN = 'ு'; // the vowel sign "u" every stem ends with: இருபத்து
/** vowel-initial unit: [value, sign that replaces the stem's final "u", rest of the word]. இருபத்து + ஒன்று = இருபத்தொன்று */
const VOWEL_UNITS: Array<[number, string, string]> = [
  [1, 'ொ', 'ன்று'], // ஒன்று
  [2, 'ி', 'ரண்டு'], // இரண்டு
  [5, 'ை', 'ந்து'], // ஐந்து
  [6, 'ா', 'று'], // ஆறு
  [7, 'ே', 'ழு'], // ஏழு
  [8, 'ெ', 'ட்டு'], // எட்டு
  [9, 'ொ', 'ன்பது'], // ஒன்பது
];
/** consonant-initial units simply follow the stem: இருபத்து + மூன்று = இருபத்துமூன்று */
const PLAIN_UNITS: Array<[number, string]> = [
  [3, 'மூன்று மூணு'],
  [4, 'நான்கு நாலு'],
  [2, 'ரெண்டு'],
];

/** 21..99 as one word, with the Tamil sandhi: இருபத்தொன்று, இருபத்தைந்து, இருபத்தேழு, இருபத்துமூன்று, இருபத்தஞ்சு. */
function buildCompounds(): NumberRow[] {
  const rows = new Map<number, string[]>();
  const put = (v: number, w: string) => rows.set(v, [...(rows.get(v) ?? []), w]);
  for (const [tv, tw] of STEMS) {
    for (const stem of tw.split(' ')) {
      const cut = stem.slice(0, -1); // drop the final "u" sign
      if (!stem.endsWith(U_SIGN)) continue;
      for (const [uv, sign, rest] of VOWEL_UNITS) put(tv + uv, cut + sign + rest);
      for (const [uv, words] of PLAIN_UNITS) for (const w of words.split(' ')) put(tv + uv, stem + w);
      put(tv + 5, cut + 'ஞ்சு'); // colloquial இருபத்தஞ்சு (அஞ்சு = 5)
    }
  }
  // Dropped after the by-ear check (numbers-roundtrip): Saaras wrote எழுபத்தேழு as "70 70" (not 77) and the colloquial
  // நாப்பத்துநாலு as "நாப்பத்து 4". Every other spelling of 77 and 44 stays ("எழுபது ஏழு", நாற்பத்துநான்கு).
  const DROPPED = new Set(['எழுபத்தேழு', 'நாப்பத்துநாலு']);
  return [...rows]
    .map(([v, w]) => [v, w.filter((s) => !DROPPED.has(s)).join(' ')] as NumberRow)
    .filter(([, w]) => w !== '');
}

const TABLE: NumberRow[] = [
  [0, 'பூஜ்ஜியம் பூஜ்யம்'],
  // "ஒரு" is the form used before another word: "ஒரு ஆயிரம்" = one thousand
  [1, 'ஒன்று ஒரு'],
  [2, 'இரண்டு ரெண்டு'],
  [3, 'மூன்று மூணு'],
  [4, 'நான்கு நாலு'],
  [5, 'ஐந்து அஞ்சு'],
  [6, 'ஆறு'],
  [7, 'ஏழு'],
  [8, 'எட்டு'],
  [9, 'ஒன்பது'],
  [10, 'பத்து'],
  [11, 'பதினொன்று'],
  [12, 'பன்னிரண்டு'],
  [13, 'பதிமூன்று'],
  [14, 'பதினான்கு'],
  [15, 'பதினைந்து'],
  [16, 'பதினாறு'],
  [17, 'பதினேழு'],
  [18, 'பதினெட்டு'],
  [19, 'பத்தொன்பது'],
  ...TENS,
  ...buildCompounds(),
];

export const ta: LangPack = {
  code: 'ta',
  bcp47: 'ta-IN',
  names: { native: 'தமிழ்', en: 'Tamil' },
  status: 'synthetic-only',
  script: {
    name: 'Tamil',
    range: RANGE,
    digits: String.fromCodePoint(...Array.from({ length: 10 }, (_, i) => 0x0be6 + i)),
  },
  numbers: {
    table: TABLE,
    // 77: its one-word form எழுபத்தேழு was heard as "70 70" by ear and dropped; "எழுபது ஏழு" (two words) still reads 77.
    missing: [77],
    tensThenUnit: true,
    multipliers: [
      // நூறு after a number ("ஐந்து நூறு"), நூற்று before one ("நூற்று ஐம்பது" = 150)
      [100, 'நூறு நூற்று'],
      [1000, 'ஆயிரம் ஆயிரத்து'],
      [100000, 'லட்சம் லட்சத்து இலட்சம் இலட்சத்து'],
      [10000000, 'கோடி கோடிகள்'],
    ],
    hundreds: [
      // the second spelling of each is the form that sits before another number: "இருநூற்று ஐம்பது" = 250
      [200, 'இருநூறு இருநூற்று'],
      [300, 'முந்நூறு முன்னூறு முந்நூற்று முன்னூற்று'],
      [400, 'நானூறு நானூற்று'],
      [500, 'ஐநூறு ஐந்நூறு ஐநூற்று ஐந்நூற்று'],
      [600, 'அறுநூறு அறுநூற்று'],
      [700, 'எழுநூறு எழுநூற்று'],
      [800, 'எண்ணூறு எண்ணூற்று'],
      // (தொள்ளாயிரத்து, the bare form before another number, was heard as 9000 by ear: left out)
      [900, 'தொள்ளாயிரம்'],
      // Not expressible: Tamil also writes "n thousand" as one word (இரண்டாயிரம் 2000, ஐயாயிரம் 5000), but the
      // plumbing only allows 100..999 here. Left out: the app asks again. Saaras mostly writes digits for these.
    ],
    fractions: [
      [0.5, 'அரை'],
      [1.5, 'ஒன்றரை'],
      [2.5, 'இரண்டரை'],
      [3.5, 'மூன்றரை'],
      [4.5, 'நான்கரை'],
      [5.5, 'ஐந்தரை'],
      [6.5, 'ஆறரை'],
      [7.5, 'ஏழரை'],
      [8.5, 'எட்டரை'],
      [9.5, 'ஒன்பதரை'],
    ],
  },
  words: {
    savings: 'சேமிப்பு சேமிப்புக்கு சேமிப்பாக சேமிப்பில் சேவிங்ஸ்',
    instalment: 'தவணை தவணையாக தவணைக்கு தவணையில் கிஸ்தி கிஸ்தீ இஎம்ஐ ஈஎம்ஐ',
    interest: 'வட்டி வட்டியாக வட்டிக்கு இன்டரஸ்ட் இன்ட்ரஸ்ட்',
    fine: 'அபராதம் அபராதமாக அபராதத்தை அபராதத்துக்கு ஃபைன் பைன்',
    loan: 'கடன் கடனாக கடனை லோன் லோனாக லோனை',
    request: 'வேண்டும் வேணும் வேண்டுமாம் தேவை கேட்டாள் கேட்டார் கேட்டார்கள் கேட்கிறாள் கேட்கிறார்',
    confirm: 'ஆமாம் ஆமா ஆம் சரி சரிதான் ஓகே ஒகே',
    reject: 'இல்லை இல்ல வேண்டாம் வேணாம் தப்பு தவறு',
    negation: 'இல்லை இல்ல வேண்டாம் வேணாம்',
    next: 'அடுத்து அடுத்த அடுத்தவர் நெக்ஸ்ட்',
    back: 'முந்தைய முந்தின பின்னோக்கி',
    endVerbs: 'முடிந்தது முடிந்துவிட்டது முடிக்கவும் முடிந்தாச்சு',
    meeting: 'கூட்டம் கூட்டத்தை மீட்டிங் மீட்டிங்கை',
    commandFillers: 'உறுப்பினர் உறுப்பினரை தயவுசெய்து செய்யவும் செய்யுங்கள்',
    absent: 'வரவில்லை வரலை வரல ஆப்சென்ட்',
    stop: [
      'ரூபாய் ரூபாயை ரூபாய்கள் ரூபா ரூ',
      'இன்று இன்றைக்கு இன்னைக்கு இப்போது இப்பொழுது',
      'கொடுத்தார் கொடுத்தாள் செலுத்தினார் செலுத்தினாள் கட்டினார் கட்டினாள் கட்டினாங்க போட்டார் போட்டாள் சேர்த்தார் சேர்த்தாள்',
      'மற்றும் மேலும் இன்னும் மட்டும் மொத்தம் உள்ளது',
      'அவர்கள் அவர்களுக்கு அவர்களின் அவள் அவங்க அவங்களுக்கு அக்கா அம்மா',
    ].join(' '),
    voteApprove: 'அனுமதி அனுமதிக்கிறோம் அனுமதிக்கலாம் ஒப்புதல் ஒப்புக்கொண்டோம் அங்கீகாரம்',
    voteReject: 'நிராகரி நிராகரிப்பு நிராகரிக்கிறோம் மறுப்பு மறுக்கிறோம் ரத்து',
    home: {
      start: 'தொடங்கு தொடங்குங்கள் தொடங்கவும் ஆரம்பி ஆரம்பிக்கவும் ஆரம்பியுங்கள் ஸ்டார்ட்',
      newWord: 'புதிய',
      add: 'சேர் சேர்க்கவும் சேருங்கள்',
      member: 'உறுப்பினர் உறுப்பினரை உறுப்பினர்கள் மெம்பர்',
      passbook: 'பாஸ்புக் பாஸ்புக்கை பாஸ்புத்தகம்',
      score: 'ஸ்கோர் மதிப்பெண் கிரேடு',
      register: 'ரிஜிஸ்டர் பதிவேடு',
      howMuch: 'எவ்வளவு எத்தனை',
      today: 'இன்று இன்றைக்கு இன்னைக்கு',
      total: 'மொத்தம்',
      collect: 'வசூல் வசூலானது வந்தது',
      group: 'குழு குழுவில் சங்கம் குரூப்',
      balance: 'கணக்கு பேலன்ஸ் இருப்பு',
      remaining: 'மீதம் மீதி பாக்கி நிலுவை',
      who: 'யார் யாருடைய யாருக்கு யாரு',
      entry: 'என்ட்ரி பதிவு',
      filler: 'காட்டு காட்டுங்கள் சொல்லுங்கள் சொல்லு திற திறக்கவும் செய் செய்யுங்கள் தயவுசெய்து',
      nameEnd: 'அவர்கள் அவர்களின் அவர்களுக்கு மற்றும் உடைய',
    },
  },
  readback: {
    rupee: 'ரூபாய்',
    savings: 'சேமிப்பு',
    instalment: 'தவணை',
    interest: 'வட்டி',
    fine: 'அபராதம்',
    and: 'மற்றும்',
    honorific: 'அவர்கள்',
    question: 'சரிதானா?',
    name: (m) => `${firstNameIn(m, RANGE)} அவர்கள்`,
    deposit: (name, parts) => `${name}, இன்று நீங்கள் ${parts} செலுத்தினீர்கள்.`,
    noDeposit: (name) => `${name}, இன்று நீங்கள் எதுவும் செலுத்தவில்லை.`,
    loanRequest: (amt) => `நீங்கள் ${amt} ரூபாய் கடன் கேட்டீர்கள்.`,
    balances: (s, l, lt) =>
      l > 0
        ? `இப்போது உங்கள் மொத்த சேமிப்பு ${s} ரூபாய், மீதமுள்ள கடன் ${lt} ரூபாய்.`
        : `இப்போது உங்கள் மொத்த சேமிப்பு ${s} ரூபாய், கடன் எதுவும் பாக்கி இல்லை.`,
    absent: (name) => `${name} இன்று வரவில்லை.`,
    warnings: {
      instalment_differs: (p) => `வழக்கமான தவணை ${p.usual} ரூபாய்.`,
      instalment_exceeds_loan: (p) => `தவணை மீதமுள்ள கடன் ${p.loanLeft} ரூபாயை விட அதிகமாக உள்ளது.`,
      savings_differs: (p) => `வாராந்திர சேமிப்பு ${p.weekly} ரூபாய்.`,
      not_said: (p) => (p.what === 'both' ? 'சேமிப்பு, தவணை சொல்லவில்லை.' : p.what === 'savings' ? 'சேமிப்பு சொல்லவில்லை.' : 'தவணை சொல்லவில்லை.'),
      instalment_no_loan: () => 'இவருக்கு கடன் எதுவும் பாக்கி இல்லை, ஆனாலும் தவணை பதிவாகிறது.',
      already_entered: () => 'இந்தக் கூட்டத்தில் இவருடைய பதிவு ஏற்கனவே உள்ளது, புதியது பழையதற்குப் பதிலாக வரும்.',
      big_amount: (p) => `${p.amount} ரூபாய் பெரிய தொகை, தயவுசெய்து சரிபாருங்கள்.`,
      unknown_name: (p) => `'${p.heard}' என்ற பெயர் பட்டியலில் இல்லை, தற்போதைய உறுப்பினரின் பதிவாக எடுத்துக்கொண்டோம்.`,
      multiple_members: () => 'ஒரு முறைக்கு ஒரு உறுப்பினரின் பதிவை மட்டும் சொல்லுங்கள்.',
      non_integer: () => 'தொகை தெளிவாகக் கேட்கவில்லை.',
      duplicate_field: () => 'ஒரே விஷயம் இரண்டு முறை கேட்டது, கடைசி தொகையை எடுத்துக்கொண்டோம்.',
      loan_request_no_amount: () => 'கடன் தொகை கேட்கவில்லை.',
      extra_amount: (p) => `${p.amount} ரூபாய் தொகை எதிலும் சேரவில்லை, விட்டுவிட்டோம்.`,
    },
  },
  answers: {
    savings: (n, s) => `${n}, உங்கள் மொத்த சேமிப்பு ${s} ரூபாய்.`,
    loan: (n, l, left) => (left > 0 ? `${n}, உங்கள் மீதமுள்ள கடன் ${l} ரூபாய்.` : `${n}, உங்களுக்கு கடன் எதுவும் பாக்கி இல்லை.`),
  },
  vote: {
    question: (n, a) => `${n} ${a} ரூபாய் கடன் கேட்டார்கள். அனுமதிக்கலாமா?`,
    approved: (n, a) => `${n} கேட்ட ${a} ரூபாய் கடன் அனுமதிக்கப்பட்டது.`,
    rejected: (n, a) => `${n} கேட்ட ${a} ரூபாய் கடன் நிராகரிக்கப்பட்டது.`,
    unclear: 'புரியவில்லை. அனுமதி அல்லது வேண்டாம் என்று சொல்லுங்கள்.',
  },
  hints: ['சேமிப்பு', 'தவணை', 'வட்டி', 'அபராதம்', 'கடன்', 'ரூபாய்', 'வரவில்லை', 'ஆமாம்', 'இல்லை', 'அடுத்து'],
  voice: {},
};
