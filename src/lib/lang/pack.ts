/**
 * Language packs. One file per language (src/lib/lang/packs/<code>.ts) holds everything the app needs to hear,
 * parse and read back that language: script, number words, money words, command words, read-back sentences and the
 * voice to speak them with. The shared parser, lexicon and read-back files read every registered pack
 * (packs/index.ts), so adding a language never edits them. Recipe: docs/ADDING_A_LANGUAGE.md.
 *
 * Still deterministic: a pack is word tables and sentence templates. No model reads or writes anything here.
 *
 * IMPORT RULE: this file and the pack files may import TYPES from anywhere, but runtime code only from this file.
 * The parser modules (normalize, numbers, lexicon, readback) import the packs, so a pack that imported them back
 * would be a cycle.
 */
import type { PackLang, RosterMember, Warning } from '../types';

/** `[value, 'spelling spelling ...']`: every spelling of one number, space separated. */
export type NumberRow = [number, string];

/** Read-back sentences of one language. Every function gets its amounts already formatted as text. */
export interface ReadbackTemplates {
  /** word after the number: "रुपये" */
  rupee: string;
  savings: string;
  instalment: string;
  interest: string;
  fine: string;
  and: string;
  honorific: string;
  /** the closing question: "सही है?" */
  question: string;
  /** how the app calls her: "सुनीता जी" */
  name: (m: RosterMember) => string;
  /** `parts` is "100 रुपये बचत और 500 रुपये किस्त" */
  deposit: (name: string, parts: string) => string;
  noDeposit: (name: string) => string;
  loanRequest: (amount: string) => string;
  /** `loanLeft` is the number (0 = no loan), `loanText` the same amount as text */
  balances: (savings: string, loanLeft: number, loanText: string) => string;
  absent: (name: string) => string;
  /** A missing code is spoken in Hindi, so a pack should have all thirteen. */
  warnings: Partial<Record<Warning['code'], (p: Record<string, number | string>) => string>>;
}

/** "Sunita, your total savings are 2300 rupees." for the home-screen questions. */
export interface AnswerTemplates {
  savings: (name: string, savings: string) => string;
  /** `left` is the number: 0 means "no loan left" */
  loan: (name: string, loan: string, left: number) => string;
}

/** The loan vote at the summary. */
export interface VoteTemplates {
  /** "<name> asked for a loan of <amount>. Approve?" */
  question: (name: string, amount: string) => string;
  approved: (name: string, amount: string) => string;
  rejected: (name: string, amount: string) => string;
  unclear: string;
}

/**
 * Word lists. Each value is ONE string of space-separated single words, all spellings speech-to-text may produce
 * (with and without case endings). A list matches whole tokens only, so a two-word phrase cannot be an entry: give
 * the joined spelling, or the one word of it that carries the meaning.
 *
 * No word may sit in two lists that mean different things, and no word may be a number word or belong to another
 * language's lists with another meaning: tests/lang-packs.test.ts checks all of it.
 */
export interface PackWords {
  // ---- money: the four things a member pays -----------------------------------------------------------------------
  savings: string;
  instalment: string;
  interest: string;
  fine: string;
  /** loan nouns; they count only next to a request verb */
  loan: string;
  /** "wants / needs / asked for" */
  request: string;
  // ---- yes / no --------------------------------------------------------------------------------------------------
  confirm: string;
  reject: string;
  /** the plain no-words among `reject` ("no", "don't"), not "wrong": next to a vote word they flip it */
  negation: string;
  // ---- meeting commands ------------------------------------------------------------------------------------------
  next: string;
  back: string;
  /** "finished / over / end" */
  endVerbs: string;
  meeting: string;
  /** "member", "please", "do": words that may sit inside "next member please" */
  commandFillers: string;
  /** one-word "did not come" / "absent" */
  absent: string;
  /** "did not come" said as two or more words ("આવ્યા નથી", "ਗੈਰ ਹਾਜ਼ਰ"): each phrase must appear in this order */
  absentPhrases?: string[];
  /** Words that never carry meaning and are never a name: rupees, today, paid, gave, and, honorifics, pronouns. */
  stop: string;
  // ---- loan vote -------------------------------------------------------------------------------------------------
  voteApprove: string;
  voteReject: string;
  // ---- home-screen commands and questions ("start the meeting", "Sunita's passbook", "how much today") ----------
  home: {
    start: string;
    /** "new" (new member, new meeting) */
    newWord: string;
    /** "add" */
    add: string;
    member: string;
    passbook: string;
    score: string;
    register: string;
    howMuch: string;
    today: string;
    total: string;
    /** "collected / came in" */
    collect: string;
    group: string;
    /** "account / balance" */
    balance: string;
    /** "left / outstanding / pending" */
    remaining: string;
    /** "who / whose" */
    who: string;
    entry: string;
    /** "show / tell / open / please": never part of a name */
    filler: string;
    /** words that end a spoken name: case words and connectors after it */
    nameEnd: string;
  };
}

export interface LangPack {
  /** the app's two-letter code; must be one of PackLang in src/lib/types.ts */
  code: PackLang;
  /** Sarvam language tag for speech-to-text and text-to-speech: "te-IN". Odia is "od-IN" here. */
  bcp47: string;
  /** Browser (Web Speech) tag when it differs from `bcp47`. Only Odia needs it: "or-IN". */
  browserTag?: string;
  names: {
    /** in its own script, for chips and pickers: "తెలుగు" */
    native: string;
    en: string;
  };
  /**
   * How far the pack has been checked. 'synthetic-only': written from references and checked against synthetic
   * speech (the bench), never by a native speaker. Say so wherever the language is listed.
   */
  status: 'synthetic-only' | 'native-reviewed';
  script: {
    /** "Telugu" */
    name: string;
    /**
     * First and last code point of the script's Unicode block: [0x0c00, 0x0c7f]. The Indic blocks share one layout,
     * so the name matcher shifts a token from this block into Devanagari to compare it with the roster.
     */
    range: [number, number];
    /** the ten native digits, zero first: "౦౧౨౩౪౫౬౭౮౯" */
    digits: string;
    /** Canonical form of one token, applied to the tables and to the input alike. Default: Unicode NFC. */
    normalize?: (token: string) => string;
  };
  numbers: {
    /** 0..99. Leave out a spelling you are not sure of: a missing word only asks back, a wrong value is money. */
    table: NumberRow[];
    /** values in 0..99 the table leaves out on purpose (say why in a comment) */
    missing?: number[];
    /**
     * true when 21..99 are SPOKEN AS TWO WORDS, tens then unit ("ఇరవై ఐదు" = 25, like "twenty five"). Then a unit
     * 1..9 right after a tens word joins it. Leave it off when the compounds are single words.
     */
    tensThenUnit?: boolean;
    /** 100, 1000, 100000, 10000000: words that multiply the number before them ("five HUNDRED") */
    multipliers: NumberRow[];
    /** "n hundred" written as ONE word (ఐదొందలు = 500), also 150 / 250 style words. May be empty. */
    hundreds: NumberRow[];
    /** half-number words that stand alone: 0.5, 1.5, 2.5 ... ("ఒకటిన్నర వేలు" = 1500). May be empty. */
    fractions: NumberRow[];
    /** words that change the NEXT number, as Hindi साढ़े (+½), पौने (−¼), सवा (+¼) do. Most languages have none. */
    modifiers?: { plusHalf?: string; minusQuarter?: string; plusQuarter?: string };
  };
  words: PackWords;
  readback: ReadbackTemplates;
  answers: AnswerTemplates;
  vote: VoteTemplates;
  /** up to about 12 key words in their usual spelling, sent to the speech engine as recognition hints */
  hints: string[];
  voice: {
    /** Sarvam bulbul:v4-flash speaker for this language. Leave out when there is no female v4 voice: bulbul:v3 "priya" speaks. */
    v4Speaker?: string;
  };
}

// ---- helpers a pack may use (pure, no imports) ---------------------------------------------------------------------

const DEVANAGARI_START = 0x0900;
const DEVANAGARI_END = 0x097f;

/**
 * A member's first name in the pack's script. Her local-script name when she has one; else her Devanagari name
 * shifted into the pack's block (the Indic blocks share one layout), so a Telugu sentence does not carry a
 * Devanagari word that the voice cannot read. Anything else (a roman name) is returned as it is.
 */
export function firstNameIn(m: Pick<RosterMember, 'nameHi' | 'nameLocal'>, range: [number, number]): string {
  const inBlock = (s: string) => [...s].some((ch) => ch.codePointAt(0)! >= range[0] && ch.codePointAt(0)! <= range[1]);
  const local = (m.nameLocal ?? '').trim().split(/\s+/)[0] ?? '';
  if (local && inBlock(local)) return local;
  const hi = m.nameHi.trim().split(/\s+/)[0] ?? '';
  let out = '';
  // drop the nukta first: the other blocks have no dotted letters at that position
  for (const ch of hi.normalize('NFD').replace(/़/g, '')) {
    const c = ch.codePointAt(0)!;
    out += c >= DEVANAGARI_START && c <= DEVANAGARI_END ? String.fromCodePoint(c - DEVANAGARI_START + range[0]) : ch;
  }
  return out.normalize('NFC');
}

/** Every `tens + unit` written as one word, for scripts that also join them: joinTensUnits(tens, units) -> rows 21..99. */
export function joinTensUnits(tens: NumberRow[], units: NumberRow[], join: (tens: string, unit: string) => string = (t, u) => t + u): NumberRow[] {
  const rows: NumberRow[] = [];
  const list = (s: string) => s.split(/\s+/).filter(Boolean);
  for (const [tv, tw] of tens) {
    for (const [uv, uw] of units) {
      const spellings: string[] = [];
      for (const t of list(tw)) for (const u of list(uw)) spellings.push(join(t, u));
      rows.push([tv + uv, spellings.join(' ')]);
    }
  }
  return rows;
}
