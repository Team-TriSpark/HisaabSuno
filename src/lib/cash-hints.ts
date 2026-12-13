/**
 * Cash diagnosis. When the counted cash is off, name the entries most likely to be wrong so she knows whom to
 * recheck. Pure and deterministic, no LLM. A hint only points; it never changes an entry and never claims certainty.
 *
 * difference = counted - expected. Negative: short (an entry is probably too high). Positive: extra (too low).
 */
import { formatIndian } from './readback';
import type { EntryFields, RosterMember } from './types';

export type HintField = 'savings' | 'instalment' | 'interest' | 'fine';
export type HintReason = 'exact' | 'duplicate' | 'slipped_zero' | 'usual';

export interface CashHint {
  memberId: number;
  field: HintField;
  /** what was entered (for a duplicate: the whole entry's total) */
  amount: number;
  /** what it may have been; never negative */
  suggested: number;
  reason: HintReason;
}

export type HintEntry = Pick<EntryFields, 'savings' | 'instalment' | 'interest' | 'fine' | 'absent'> & { memberId: number };
export type HintMember = Pick<RosterMember, 'id' | 'nameHi' | 'nameEn' | 'usualInstalment' | 'loanLeft'>;

const FIELDS: HintField[] = ['savings', 'instalment', 'interest', 'fine'];
const RANK: Record<HintReason, number> = { exact: 0, duplicate: 1, slipped_zero: 2, usual: 3 };
export const MAX_HINTS = 3;

function entryTotal(e: HintEntry): number {
  return e.savings + e.instalment + e.interest + e.fine;
}

export function cashHints(
  entries: HintEntry[],
  members: HintMember[],
  difference: number,
  weeklySaving = 0,
): CashHint[] {
  if (!Number.isFinite(difference) || !Number.isInteger(difference) || difference === 0) return [];
  const d = Math.abs(difference);
  const short = difference < 0;
  const byId = new Map(members.map((m) => [m.id, m]));
  const live = entries.filter((e) => !e.absent && byId.has(e.memberId));
  const found: CashHint[] = [];
  const add = (memberId: number, field: HintField, amount: number, suggested: number, reason: HintReason) => {
    if (suggested < 0 || !Number.isInteger(suggested) || suggested === amount) return;
    found.push({ memberId, field, amount, suggested, reason });
  };

  for (const e of live) {
    for (const f of FIELDS) {
      const a = e[f];
      // exact: short means it was never paid (or written twice); extra means she may have paid double
      if (a === d) add(e.memberId, f, a, short ? 0 : a + d, 'exact');
      // slipped zero: short = a 0 added (500 for 50); extra = a 0 dropped (50 for 500)
      if (short && a > 0 && (a * 9) % 10 === 0 && a - a / 10 === d) add(e.memberId, f, a, a / 10, 'slipped_zero');
      if (!short && a > 0 && 9 * a === d) add(e.memberId, f, a, a * 10, 'slipped_zero');
    }
    // usual pattern
    const m = byId.get(e.memberId)!;
    if (m.loanLeft > 0 && m.usualInstalment > 0 && (short ? e.instalment - m.usualInstalment : m.usualInstalment - e.instalment) === d) {
      add(e.memberId, 'instalment', e.instalment, m.usualInstalment, 'usual');
    }
    if (weeklySaving > 0 && (short ? e.savings - weeklySaving : weeklySaving - e.savings) === d) {
      add(e.memberId, 'savings', e.savings, weeklySaving, 'usual');
    }
  }

  // duplicate: two members with identical entries, and one entry's total is the whole shortfall
  if (short) {
    const seen = new Map<string, HintEntry[]>();
    for (const e of live) {
      if (entryTotal(e) !== d) continue;
      const key = FIELDS.map((f) => e[f]).join('|');
      seen.set(key, [...(seen.get(key) ?? []), e]);
    }
    for (const group of seen.values()) {
      if (group.length < 2) continue;
      for (const e of group) {
        const f = FIELDS.reduce((best, k) => (e[k] > e[best] ? k : best), FIELDS[0]);
        add(e.memberId, f, entryTotal(e), 0, 'duplicate');
      }
    }
  }

  // one hint per member and field: keep the best-ranked
  const best = new Map<string, CashHint>();
  for (const h of found) {
    const k = `${h.memberId}:${h.field}`;
    const cur = best.get(k);
    if (!cur || RANK[h.reason] < RANK[cur.reason]) best.set(k, h);
  }
  return [...best.values()]
    .sort((a, b) => RANK[a.reason] - RANK[b.reason] || b.amount - a.amount || a.memberId - b.memberId)
    .slice(0, MAX_HINTS);
}

const FIELD_HI: Record<HintField, string> = { savings: 'बचत', instalment: 'किस्त', interest: 'ब्याज', fine: 'जुर्माना' };
const FIELD_EN: Record<HintField, string> = { savings: 'savings', instalment: 'instalment', interest: 'interest', fine: 'fine' };

function inr(n: number, forSpeech: boolean): string {
  return forSpeech ? `${n} रुपये` : `₹${formatIndian(n)}`;
}

/** "कमला देवी, किस्त ₹500 (कहीं ₹450 तो नहीं?)" */
export function cashHintBodyHi(h: CashHint, m: Pick<HintMember, 'nameHi'>, forSpeech = false): string {
  let tail: string;
  if (h.reason === 'duplicate') tail = '(कहीं दो बार तो नहीं लिखा?)';
  else if (h.suggested === 0) tail = '(कहीं दिया ही नहीं, या दो बार लिखा गया?)';
  else tail = `(कहीं ${inr(h.suggested, forSpeech)} तो नहीं?)`;
  return `${m.nameHi}, ${FIELD_HI[h.field]} ${inr(h.amount, forSpeech)} ${tail}`;
}

export function cashHintBodyEn(h: CashHint, m: Pick<HintMember, 'nameEn'>): string {
  const amt = `₹${formatIndian(h.amount)}`;
  let tail: string;
  if (h.reason === 'duplicate') tail = '(maybe entered twice?)';
  else if (h.suggested === 0) tail = '(maybe not paid at all, or written twice?)';
  else tail = `(maybe ₹${formatIndian(h.suggested)}?)`;
  return `${m.nameEn}, ${FIELD_EN[h.field]} ${amt} ${tail}`;
}

export const CASH_HINT_LEAD_HI = 'शायद इन्हें दोबारा देखें:';
export const CASH_HINT_LEAD_EN = 'Maybe check these again:';

/** Spoken after the "कम है" line: the first hint only. */
export function cashHintSpeechHi(h: CashHint, m: Pick<HintMember, 'nameHi'>): string {
  return `${CASH_HINT_LEAD_HI} ${cashHintBodyHi(h, m, true)}`;
}
export function cashHintSpeechEn(h: CashHint, m: Pick<HintMember, 'nameEn'>): string {
  return `${CASH_HINT_LEAD_EN} ${cashHintBodyEn(h, m).replace(/₹/g, '')}`;
}
