/**
 * Voice intents the UI needs: home commands, the loan vote, and "new member" by voice.
 *
 * MERGE NOTE: the real parsers live in src/lib/commands.ts (owner: Dhruv, branch r3/voice), which did not exist
 * when this was written. A dynamic import of a missing module breaks the Next build, so this file holds a small
 * local keyword matcher with the same shape. Once commands.ts is merged, replace the three function bodies with
 * calls into it (keep the return types, which the screens use). Everything here is pure and tested
 * (tests/voice-intents.test.ts).
 */
import { judgeName } from '../parse/names';
import { tokenize } from '../parse/normalize';
import { findNumbers } from '../parse/numbers';
import type { RosterMember } from '../types';

export type HomeCommand =
  | { kind: 'start' }
  | { kind: 'passbook'; memberId: number | null; candidates?: number[] }
  | { kind: 'score' }
  | { kind: 'register' }
  | { kind: 'loans' }
  | { kind: 'group' }
  | { kind: 'cluster' }
  | { kind: 'unknown' };

const words = (s: string) => new Set(tokenize(s));
const W = {
  meeting: words('मीटिंग meeting बैठक baithak'),
  start: words('शुरू shuru start chalu चालू begin kholo खोलो'),
  passbook: words('पासबुक passbook pasbuk खाता khata hisab हिसाब balance बैलेंस'),
  score: words('स्कोर score grade ग्रेड रेटिंग rating पंचसूत्र panchsutra'),
  register: words('रजिस्टर register rajister'),
  loans: words('लोन loan loans lon कर्ज़ karz ऋण'),
  group: words('समूह samuh group ग्रुप सदस्य sadasya members member'),
  cluster: words('crp सीआरपी क्लस्टर cluster sare सारे sab सब groups ग्रुपों'),
};

const has = (toks: string[], set: Set<string>) => toks.some((t) => set.has(t));

/** "मीटिंग शुरू करो", "सुनीता की पासबुक", "स्कोर बताओ", "रजिस्टर दिखाओ", "लोन". */
export function matchHomeCommand(text: string, roster: RosterMember[]): HomeCommand {
  const toks = tokenize(text);
  if (!toks.length) return { kind: 'unknown' };
  if (has(toks, W.passbook)) {
    for (const t of toks) {
      const v = judgeName(t, roster);
      if (v.status === 'matched') return { kind: 'passbook', memberId: v.memberId };
      if (v.status === 'ambiguous') return { kind: 'passbook', memberId: null, candidates: v.candidates };
    }
    return { kind: 'passbook', memberId: null };
  }
  if (has(toks, W.meeting) && (has(toks, W.start) || toks.length <= 2)) return { kind: 'start' };
  if (has(toks, W.start)) return { kind: 'start' };
  if (has(toks, W.score)) return { kind: 'score' };
  if (has(toks, W.register)) return { kind: 'register' };
  if (has(toks, W.cluster)) return { kind: 'cluster' };
  if (has(toks, W.loans)) return { kind: 'loans' };
  if (has(toks, W.group)) return { kind: 'group' };
  // a member's name alone opens her passbook
  for (const t of toks) {
    const v = judgeName(t, roster);
    if (v.status === 'matched') return { kind: 'passbook', memberId: v.memberId };
  }
  return { kind: 'unknown' };
}

const APPROVE = words('मंज़ूर मंजूर manjur manzoor manjoor मंजूरी हाँ हां haan han ha yes pass पास approve approved ठीक thik theek sahi सही ok okay दे de do दो diya');
const REJECT = words('नामंज़ूर नामंजूर namanjur namanzoor नहीं नही nahi nahin no reject rejected fail mat मत ना na cancel');

/** The loan vote: "मंज़ूर / हाँ / pass" or "नामंज़ूर / नहीं / reject". Reject wins a tie (fail closed). */
export function matchVote(text: string): 'approve' | 'reject' | null {
  const toks = tokenize(text);
  if (toks.some((t) => REJECT.has(t))) return 'reject';
  if (toks.some((t) => APPROVE.has(t))) return 'approve';
  return null;
}

const NEW_MEMBER = words('नया नई नए naya nayi new सदस्य sadasya member मेंबर name नाम naam है hai का ki की ke');
const SAVINGS = words('बचत bachat saving savings');
const LOAN = words('लोन loan lon कर्ज़ karz बाकी baki');
const FILLER = words('रुपये rupaye rupees rs और aur and with');

export interface NewMemberIntent {
  nameHi: string;
  savings: number;
  loanLeft: number;
}

/**
 * "नया सदस्य पूजा शर्मा, बचत दो हज़ार" -> { nameHi: "पूजा शर्मा", savings: 2000, loanLeft: 0 }.
 * The name is the words that are not keywords or numbers, kept as she said them. null when no name is left.
 */
export function matchNewMember(text: string): NewMemberIntent | null {
  const raw = text.replace(/[,।.!?]/g, ' ').split(/\s+/).filter(Boolean);
  const toks = tokenize(text);
  const nums = findNumbers(toks);
  const numTok = new Set<number>();
  for (const n of nums) for (let i = n.start; i < n.end; i++) numTok.add(i);
  let savings = 0;
  let loanLeft = 0;
  // left-to-right pairing (as in the entry parser): a keyword pairs with the adjacent number, each keyword once
  const used = new Set<number>();
  const kind = (i: number) => (i < 0 || i >= toks.length || used.has(i) ? null : LOAN.has(toks[i]) ? 'loan' : SAVINGS.has(toks[i]) ? 'savings' : null);
  for (const n of nums) {
    if (!n.integer) continue;
    let k = kind(n.start - 1);
    let at = n.start - 1;
    if (!k) {
      k = kind(n.end);
      at = n.end;
    }
    if (k) used.add(at);
    if (k === 'loan') loanLeft = n.value;
    else if (k === 'savings' || !savings) savings = n.value;
  }
  // name: raw words whose canonical token is not a keyword, filler or part of a number
  const name: string[] = [];
  for (const w of raw) {
    const t = tokenize(w);
    if (!t.length) continue;
    const skip = t.every((x) => NEW_MEMBER.has(x) || SAVINGS.has(x) || LOAN.has(x) || FILLER.has(x) || /^\d/.test(x) || toks.indexOf(x) >= 0 && numTok.has(toks.indexOf(x)));
    if (!skip) name.push(w);
  }
  const nameHi = name.join(' ').trim();
  if (!nameHi) return null;
  return { nameHi, savings, loanLeft };
}
