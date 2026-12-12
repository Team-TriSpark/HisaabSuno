/**
 * Home-screen voice commands: "मीटिंग शुरू करो", "सुनीता की पासबुक", "स्कोर बताओ", "रजिस्टर दिखाओ", "लोन दिखाओ",
 * "नया सदस्य पूजा शर्मा, बचत दो हज़ार". Hindi, English, Marathi, Bengali and Kannada.
 *
 * Pure and deterministic, like the entry parser: it returns a typed intent and never touches money. Adding a member
 * returns what was heard so the screen can read it back and ask for a yes before anything is created.
 */
import { CATEGORY, LOAN_WORDS, REQUEST_WORDS } from './parse/lexicon';
import { hasBengali, hasDevanagari, hasKannada, tokenize, toDevanagari } from './parse/normalize';
import { judgeName } from './parse/names';
import { findEntryNumbers, isNumberToken, type NumberSpan } from './parse/numbers';
import { romanizeName } from './parse/translit';
import type { Lang, RosterMember } from './types';

export type HomeIntent =
  | { type: 'start_meeting' }
  | { type: 'open_passbook'; memberId: number | null; candidates?: number[]; heard?: string }
  | { type: 'tell_score' }
  | { type: 'show_register' }
  | { type: 'show_loans' }
  | {
      type: 'add_member';
      /** the name as heard, in Devanagari (also made from a Bengali or Kannada name) */
      nameHi?: string;
      /** the name as heard when it is Bengali or Kannada script */
      nameLocal?: string;
      /** a guessed English spelling (editable); '' when no name was heard */
      nameEn: string;
      lang: Lang;
      savings?: number;
      loanLeft?: number;
      /** an amount she said with no word saying what it is: the screen asks */
      unpairedAmount?: number;
      /** true when "new member" was said with no name */
      missingName: boolean;
    }
  | { type: 'unknown' };

function words(list: string): Set<string> {
  const out = new Set<string>();
  for (const w of list.split(/\s+/).filter(Boolean)) for (const t of tokenize(w)) out.add(t);
  return out;
}

const MEETING = words('मीटिंग meeting মিটিং ಮೀಟಿಂಗ್ सभा ಸಭೆ');
const START = words(
  'शुरू शुरु शुरुआत शुरूआत chalu चालू start begin shuru shuruat open सुरू सुरुवात शुरू করো শুরু ಶುರು ಪ್ರಾರಂಭ ಪ್ರಾರಂಭಿಸಿ ಆರಂಭ ಆರಂಭಿಸಿ',
);
const NEW_WORD = words('नया नई नयी naya nayi nai new नवीन नवा নতুন ಹೊಸ ಹೊಸದಾಗಿ');
const ADD_WORD = words('add जोड़ो जोड़ना जोड़ें jodo jodna jodein जोडा जोडणे যোগ জুড়ুন জোড়ো ಸೇರಿಸಿ ಸೇರಿಸು ಸೇರಿಸಿರಿ darj दर्ज');
const MEMBER = words('member members सदस्य sadasya sadasy सभासद সদস্য ಸದಸ್ಯ ಸದಸ್ಯರನ್ನು ಸದಸ್ಯೆ ಸದಸ್ಯರು');
const PASSBOOK = words('passbook पासबुक pasbuk खाता khata खाते পাসবুক খাতা ಪಾಸ್ಬುಕ್ ಖಾತೆ');
const SCORE = words('score स्कोर grade ग्रेड rating रेटिंग স্কোর ಸ್ಕೋರ್ ಗ್ರೇಡ್');
const REGISTER = words('register रजिस्टर रेजिस्टर बही রেজিস্টার ರಿಜಿಸ್ಟರ್ ರಜಿಸ್ಟರ್');
const LOANS = words('loans लोन loan कर्ज़ कर्ज karz ऋण ঋণ লোন ಸಾಲ ಲೋನ್');
/** words that end a name: connectors and "what comes next" markers */
const NAME_END = words('ne ने ka का ki की ko को ke के hai है aur और and with saath साथ baki baaki बाकी bakaya बकाया outstanding balance');
const FILLER = words(
  'please plz kijiye कीजिए karo करो kare करें karna करना dikhao दिखाओ dikha दिखा batao बताओ bataiye बताइए bolo show tell open kholo खोलो ' +
    'dekho देखो de दे do jao जाओ चलो chalo कृपया करा दाखवा सांगा বলো দেখাও দেখান করুন করো ಹೇಳಿ ತೋರಿಸಿ ತೋರಿಸು ತೆರೆಯಿರಿ ಮಾಡಿ ಮಾಡು ದಯವಿಟ್ಟು ' +
    'meri mera mere ka ki ke का की के of the a an',
);

/** Join "pass book" / "पास बुक" the way STT often splits it. */
function fixSplitWords(text: string): string {
  return text.replace(/pass\s+book/gi, 'passbook').replace(/पास\s+बुक/g, 'पासबुक').replace(/ಪಾಸ್\s*ಬುಕ್/g, 'ಪಾಸ್ಬುಕ್');
}

interface Item {
  kind: 'N' | 'K';
  field?: 'savings' | 'loanLeft';
  span?: NumberSpan;
  pos: number;
}

export function parseHomeCommand(text: string, roster: RosterMember[] = []): HomeIntent {
  const fixed = fixSplitWords(text);
  const tokens = tokenize(fixed);
  if (!tokens.length) return { type: 'unknown' };
  const has = (set: Set<string>) => tokens.some((t) => set.has(t));

  // ---- add a member -----------------------------------------------------------------------------------------
  if (has(MEMBER) && (has(NEW_WORD) || has(ADD_WORD))) return parseAddMember(fixed);

  // ---- passbook -----------------------------------------------------------------------------------------------
  if (has(PASSBOOK)) {
    const found = findMember(tokens, roster);
    return { type: 'open_passbook', ...found };
  }

  if (has(SCORE)) return { type: 'tell_score' };
  if (has(REGISTER)) return { type: 'show_register' };

  // ---- loans: "loan dikhao"; a loan REQUEST ("loan chahiye") is a meeting entry, not a home command ---------------
  if (has(LOANS) && !tokens.some((t) => REQUEST_WORDS.has(t))) return { type: 'show_loans' };

  // ---- start the meeting ----------------------------------------------------------------------------------------
  if (has(START) && (has(MEETING) || tokens.every((t) => START.has(t) || FILLER.has(t) || MEETING.has(t)))) {
    return { type: 'start_meeting' };
  }
  if (has(NEW_WORD) && has(MEETING)) return { type: 'start_meeting' };

  return { type: 'unknown' };
}

/** Which member does "सुनीता की पासबुक" mean? */
function findMember(tokens: string[], roster: RosterMember[]): { memberId: number | null; candidates?: number[]; heard?: string } {
  const hits: number[] = [];
  let ambiguous: number[] | undefined;
  let heard: string | undefined;
  for (const t of tokens) {
    if (PASSBOOK.has(t) || FILLER.has(t) || NAME_END.has(t) || isNumberToken(t)) continue;
    const v = judgeName(t, roster);
    if (v.status === 'matched' && !hits.includes(v.memberId)) hits.push(v.memberId);
    else if (v.status === 'ambiguous') {
      ambiguous = v.candidates;
      heard = t;
    }
  }
  if (hits.length === 1 && !ambiguous) return { memberId: hits[0] };
  if (hits.length > 1) return { memberId: null, candidates: hits };
  if (ambiguous) return { memberId: null, candidates: ambiguous, heard };
  return { memberId: null };
}

function parseAddMember(raw: string): HomeIntent {
  // keep the words as spoken (tokenize() canonicalises them: "pooja" would become "puja")
  const rawWords = raw.split(/[\s,;:!?।|]+/).filter(Boolean);
  const wordTokens = rawWords.map((w) => tokenize(w));
  const flat: Array<{ tok: string; word: number }> = [];
  wordTokens.forEach((ts, wi) => ts.forEach((tok) => flat.push({ tok, word: wi })));

  const isTrigger = (t: string) => MEMBER.has(t) || NEW_WORD.has(t) || ADD_WORD.has(t);
  let lastTrigger = -1;
  flat.forEach((f, i) => {
    if (isTrigger(f.tok)) lastTrigger = i;
  });

  const nameWords: number[] = [];
  let i = lastTrigger + 1;
  for (; i < flat.length; i++) {
    const { tok, word } = flat[i];
    if (FILLER.has(tok) && nameWords.length === 0) continue;
    if (isNumberToken(tok) || CATEGORY.has(tok) || LOAN_WORDS.has(tok) || NAME_END.has(tok) || isTrigger(tok) || FILLER.has(tok)) break;
    if (!nameWords.includes(word)) nameWords.push(word);
    if (nameWords.length >= 4) {
      i++;
      break;
    }
  }
  // the name may also come BEFORE the trigger ("पूजा शर्मा नया सदस्य"): only when nothing followed it
  if (nameWords.length === 0 && lastTrigger > 0) {
    const before: number[] = [];
    for (let k = 0; k < lastTrigger && before.length < 4; k++) {
      const { tok, word } = flat[k];
      if (isTrigger(tok) || FILLER.has(tok) || isNumberToken(tok) || CATEGORY.has(tok) || NAME_END.has(tok)) {
        before.length = 0;
        continue;
      }
      if (!before.includes(word)) before.push(word);
    }
    if (before.length) nameWords.push(...before);
  }

  const name = nameWords.map((w) => rawWords[w].replace(/[.​-‍]/g, '')).join(' ').trim();

  // ---- amounts after the name: "बचत दो हज़ार", "लोन पाँच हज़ार बाकी" -----------------------------------------------
  const rest = flat.slice(i).map((f) => f.tok);
  const spans = findEntryNumbers(rest).filter((s) => s.integer);
  const items: Item[] = [];
  const used = new Set<number>();
  for (const s of spans) {
    items.push({ kind: 'N', span: s, pos: s.start });
    for (let k = s.start; k < s.end; k++) used.add(k);
  }
  rest.forEach((t, k) => {
    if (used.has(k)) return;
    if (CATEGORY.get(t) === 'savings') items.push({ kind: 'K', field: 'savings', pos: k });
    else if (LOAN_WORDS.has(t) || (NAME_END.has(t) && /^(baki|baaki|बाकी|bakaya|बकाया|outstanding)$/.test(t))) {
      items.push({ kind: 'K', field: 'loanLeft', pos: k });
    }
  });
  items.sort((a, b) => a.pos - b.pos);
  let savings: number | undefined;
  let loanLeft: number | undefined;
  let unpaired: number | undefined;
  for (let k = 0; k < items.length; k++) {
    const a = items[k];
    const b = items[k + 1];
    if (b && a.kind !== b.kind) {
      const n = a.kind === 'N' ? a : b;
      const kw = a.kind === 'K' ? a : b;
      if (kw.field === 'savings') savings = n.span!.value;
      else loanLeft = n.span!.value;
      k++;
    } else if (a.kind === 'N' && unpaired === undefined) {
      unpaired = a.span!.value;
    }
  }

  const script: Lang = hasKannada(name) ? 'kn' : hasBengali(name) ? 'bn' : 'hi';
  const out: Extract<HomeIntent, { type: 'add_member' }> = {
    type: 'add_member',
    nameEn: name ? romanizeName(name) : '',
    lang: script,
    missingName: name === '',
  };
  if (name) {
    if (hasDevanagari(name)) out.nameHi = name;
    else if (hasBengali(name) || hasKannada(name)) {
      out.nameLocal = name;
      out.nameHi = toDevanagari(name);
    }
  }
  if (savings !== undefined) out.savings = savings;
  if (loanLeft !== undefined) out.loanLeft = loanLeft;
  if (unpaired !== undefined) out.unpairedAmount = unpaired;
  return out;
}

/** Alias for callers that think of it as "the command parser". */
export const parseCommand = parseHomeCommand;
