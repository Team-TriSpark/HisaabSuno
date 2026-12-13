/**
 * Utterance parser: transcript + roster + highlighted member -> intent, fields, name match, warnings.
 *
 * Deterministic and pure. This is the ONLY place that turns speech into rupees. No LLM.
 *
 * Pairing rule for "number <-> category": walk the sequence of numbers (N) and category keywords (K)
 * left to right and pair each item with its right neighbour when that neighbour is of the other kind.
 * So "100 bachat 500 kisht" (N K N K) and "bachat 100 kisht 500" (K N K N) both pair correctly, and a
 * trailing "500" with no keyword is left unpaired (the "ambiguous amount" case).
 */
import { findEntryNumbers, findNumbers, isNumberToken, type NumberSpan } from './numbers';
import { tokenize } from './normalize';
import {
  ABSENT_PHRASES,
  ABSENT_WORDS,
  CATEGORY,
  COMMAND_BACK,
  COMMAND_END_VERBS,
  COMMAND_FILLERS,
  COMMAND_NEXT,
  CONFIRM_WORDS,
  LOAN_WORDS,
  MEETING_WORDS,
  REJECT_WORDS,
  REQUEST_WORDS,
  STOPWORDS,
  USUAL_PHRASES,
  isComeForm,
} from './lexicon';
import { judgeName } from './names';
import type { EntryFields, MoneyField, RosterMember, Warning } from '../types';

export type Intent = 'entry' | 'confirm' | 'reject' | 'command' | 'cash' | 'unknown' | 'empty';
export type Command = 'next' | 'back' | 'end';
export type ParseMode = 'entry' | 'cash';

export interface NameMatch {
  /** none: no name spoken. current: the highlighted member. matched: another member. ambiguous: ask. unknown: not in roster. multiple: several members named. */
  status: 'none' | 'current' | 'matched' | 'ambiguous' | 'unknown' | 'multiple';
  candidates?: number[];
  heard?: string;
}

export interface AmbiguousAmount {
  amount: number;
  /** categories she can pick from */
  options: MoneyField[];
}

export interface ParseResult {
  intent: Intent;
  transcript: string;
  /** Member this entry is for: the named member, or the highlighted one. null while a name choice is pending. */
  memberId: number | null;
  nameMatch: NameMatch;
  /** Only the fields that were spoken. */
  fields: Partial<EntryFields>;
  command?: Command;
  cashAmount?: number;
  ambiguousAmount?: AmbiguousAmount;
  /** She said "same as usual": the service layer fills savings / instalment from the group and the member. */
  usual?: boolean;
  warnings: Warning[];
}

export interface ParseContext {
  roster: RosterMember[];
  currentMemberId: number;
  mode?: ParseMode;
}

interface Item {
  kind: 'N' | 'K';
  field?: MoneyField;
  span?: NumberSpan;
  pos: number;
}

function blank(transcript: string, memberId: number | null, intent: Intent): ParseResult {
  return { intent, transcript, memberId, nameMatch: { status: 'none' }, fields: {}, warnings: [] };
}

export function parseUtterance(transcript: string, ctx: ParseContext): ParseResult {
  const stripped = stripUsual(dropStutter(tokenize(transcript)));
  const tokens = stripped.tokens;
  const usual = stripped.usual;
  const current = ctx.roster.find((m) => m.id === ctx.currentMemberId);

  if (tokens.length === 0 && !usual) return blank(transcript, ctx.currentMemberId, 'empty');

  if (ctx.mode === 'cash') {
    const spans = findNumbers(tokens);
    const res = blank(transcript, ctx.currentMemberId, 'unknown');
    const s = spans.find((x) => x.integer);
    if (s) {
      res.intent = 'cash';
      res.cashAmount = s.value;
    }
    return res;
  }

  const hasNumbers = findEntryNumbers(tokens).length > 0;

  // ---- names -------------------------------------------------------------------------------
  const nameHits: Array<{ index: number; memberId: number; ambiguous?: number[]; token: string }> = [];
  const unknownNames: string[] = [];
  tokens.forEach((tok, i) => {
    if (isNumberToken(tok) || CATEGORY.has(tok) || STOPWORDS.has(tok)) return;
    if (LOAN_WORDS.has(tok) || REQUEST_WORDS.has(tok) || CONFIRM_WORDS.has(tok) || REJECT_WORDS.has(tok)) return;
    if (ABSENT_WORDS.has(tok) || COMMAND_NEXT.has(tok) || COMMAND_BACK.has(tok) || COMMAND_END_VERBS.has(tok)) return;
    if (MEETING_WORDS.has(tok) || COMMAND_FILLERS.has(tok) || isComeForm(tok)) return;
    const v = judgeName(tok, ctx.roster);
    if (v.status === 'matched') nameHits.push({ index: i, memberId: v.memberId, token: tok });
    else if (v.status === 'ambiguous') nameHits.push({ index: i, memberId: -1, ambiguous: v.candidates, token: tok });
    else {
      // an unknown word right before ne/ko/ki/ka, or the very first word, is probably a name that is not in the roster
      const next = tokens[i + 1];
      const markers = new Set(['ne', 'ko', 'ki', 'ka', 'ke', 'ने', 'को', 'की', 'का', 'के']);
      if (tok.length >= 3 && ((next && markers.has(next)) || i === 0) && !/^[a-z]{1,2}$/.test(tok)) {
        unknownNames.push(tok);
      }
    }
  });

  // ---- command ------------------------------------------------------------------------------
  if (!hasNumbers) {
    const rest = tokens.filter(
      (t) => !STOPWORDS.has(t) && !COMMAND_FILLERS.has(t) && !nameHits.some((h) => tokens[h.index] === t),
    );
    const cmd = detectCommand(rest);
    if (cmd) {
      const r = blank(transcript, ctx.currentMemberId, 'command');
      r.command = cmd;
      return r;
    }
  }

  // ---- absent -------------------------------------------------------------------------------
  const absent = detectAbsent(tokens);

  // ---- leading reject ("nahi, kisht 400") ------------------------------------------------------
  const firstMeaningful = tokens.findIndex((t) => !STOPWORDS.has(t) || REJECT_WORDS.has(t));
  // "sahi nahi" / "सही नहीं": a bare yes-word followed by a no-word is a no, never a yes
  const bareNo =
    !hasNumbers &&
    !absent &&
    tokens.some((t) => REJECT_WORDS.has(t)) &&
    tokens.every((t) => STOPWORDS.has(t) || REJECT_WORDS.has(t) || CONFIRM_WORDS.has(t));
  const startsWithReject =
    !absent && ((firstMeaningful >= 0 && REJECT_WORDS.has(tokens[firstMeaningful])) || bareNo);

  // ---- confirm ("haan", "sahi hai", "ji") ------------------------------------------------------
  if (!hasNumbers && !absent && !startsWithReject) {
    const meaningful = tokens.filter((t) => !STOPWORDS.has(t) || CONFIRM_WORDS.has(t));
    if (meaningful.length > 0 && meaningful.every((t) => CONFIRM_WORDS.has(t))) {
      return blank(transcript, ctx.currentMemberId, 'confirm');
    }
  }

  // ---- who is this about? -------------------------------------------------------------------------
  const res = blank(transcript, ctx.currentMemberId, startsWithReject ? 'reject' : 'entry');
  let scopeTokens = tokens;
  const distinct = [...new Set(nameHits.filter((h) => h.memberId >= 0).map((h) => h.memberId))];
  const ambiguousHit = nameHits.find((h) => h.ambiguous);

  if (distinct.length >= 2 && !ambiguousHit) {
    // Several members in one phrase: keep only the highlighted member's own segment, ask her to go one at a time.
    res.nameMatch = { status: 'multiple', candidates: distinct };
    res.warnings.push({ code: 'multiple_members' });
    const sorted = [...nameHits].sort((a, b) => a.index - b.index);
    const mine = sorted.findIndex((h) => h.memberId === ctx.currentMemberId);
    if (mine >= 0) {
      const from = sorted[mine].index;
      const to = sorted[mine + 1]?.index ?? tokens.length;
      scopeTokens = tokens.slice(from, to);
    } else {
      scopeTokens = [];
    }
  } else if (ambiguousHit && distinct.length === 0) {
    res.nameMatch = { status: 'ambiguous', candidates: ambiguousHit.ambiguous, heard: ambiguousHit.token };
    res.memberId = null;
  } else if (distinct.length >= 1) {
    const id = distinct[0];
    res.memberId = id;
    res.nameMatch = { status: id === ctx.currentMemberId ? 'current' : 'matched', candidates: [id] };
  } else if (unknownNames.length) {
    res.nameMatch = { status: 'unknown', heard: unknownNames[0] };
    res.warnings.push({ code: 'unknown_name', params: { heard: unknownNames[0] } });
  }

  const target =
    ctx.roster.find((m) => m.id === res.memberId) ?? (res.memberId === null ? undefined : current);

  if (absent) {
    res.fields = { absent: true };
    return res;
  }

  extractFields(scopeTokens, target, res);
  if (usual && res.intent === 'entry') res.usual = true;
  if (res.intent === 'entry' && !Object.keys(res.fields).length && !res.ambiguousAmount && !res.usual) {
    res.intent = res.nameMatch.status === 'ambiguous' ? 'entry' : 'unknown';
  }
  return res;
}

/**
 * STT stutter: "sau sau bachat" is one hundred, not two. Only repeated number WORDS are collapsed; repeated digits
 * ("100 100") are left alone, because two typed numbers are a real thing she may have meant.
 */
function dropStutter(tokens: string[]): string[] {
  return tokens.filter((t, i) => !(i > 0 && t === tokens[i - 1] && isNumberToken(t) && !/^\d/.test(t)));
}

/** Remove "same as usual" phrases from the tokens and report whether one was there. */
function stripUsual(tokens: string[]): { tokens: string[]; usual: boolean } {
  const out: string[] = [];
  let usual = false;
  for (let i = 0; i < tokens.length; ) {
    const seq = USUAL_PHRASES.find((p) => p.every((t, k) => tokens[i + k] === t));
    if (seq) {
      usual = true;
      i += seq.length;
    } else out.push(tokens[i++]);
  }
  return { tokens: out, usual };
}

function detectCommand(rest: string[]): Command | null {
  if (rest.length === 0 || rest.length > 4) return null;
  const has = (set: Set<string>) => rest.some((t) => set.has(t));
  const onlyKnown = rest.every(
    (t) =>
      COMMAND_NEXT.has(t) || COMMAND_BACK.has(t) || COMMAND_END_VERBS.has(t) || MEETING_WORDS.has(t) || STOPWORDS.has(t),
  );
  if (!onlyKnown) return null;
  if (has(COMMAND_END_VERBS)) {
    // "back" and "end" can both appear in "band"; end verbs win only when they are really there
    return 'end';
  }
  if (has(COMMAND_BACK)) return 'back';
  if (has(COMMAND_NEXT)) return 'next';
  return null;
}

function detectAbsent(tokens: string[]): boolean {
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (ABSENT_WORDS.has(t)) return true;
    if (ABSENT_PHRASES.some((seq) => seq.every((s, k) => tokens[i + k] === s))) return true;
    if (REJECT_WORDS.has(t)) {
      // "nahi aayi", "nahi aa payi", "nahin aaye"
      for (let k = 1; k <= 2; k++) {
        const nx = tokens[i + k];
        if (nx && isComeForm(nx)) return true;
      }
      // Marathi / Hindi order: "आली नाही", "aayi nahi"
      for (let k = 1; k <= 2; k++) {
        const pv = tokens[i - k];
        if (pv && isComeForm(pv)) return true;
      }
    }
  }
  return false;
}

function extractFields(tokens: string[], target: RosterMember | undefined, res: ParseResult) {
  const spans = findEntryNumbers(tokens);
  const requestVerb = tokens.some((t) => REQUEST_WORDS.has(t));

  const items: Item[] = [];
  const consumedNumberTokens = new Set<number>();
  for (const s of spans) {
    if (!s.integer) {
      res.warnings.push({ code: 'non_integer', params: { value: s.value } });
      continue;
    }
    items.push({ kind: 'N', span: s, pos: s.start });
    for (let i = s.start; i < s.end; i++) consumedNumberTokens.add(i);
  }
  tokens.forEach((t, i) => {
    if (consumedNumberTokens.has(i)) return;
    const f = CATEGORY.get(t);
    if (f) items.push({ kind: 'K', field: f as MoneyField, pos: i });
    else if (requestVerb && (LOAN_WORDS.has(t) || REQUEST_WORDS.has(t))) {
      items.push({ kind: 'K', field: 'loanRequest', pos: i });
    }
  });
  items.sort((a, b) => a.pos - b.pos);

  const unpaired: NumberSpan[] = [];
  const set = (field: MoneyField, value: number) => {
    if (res.fields[field] !== undefined && res.fields[field] !== value) {
      res.warnings.push({ code: 'duplicate_field', params: { field } });
    }
    res.fields[field] = value;
  };
  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    const b = items[i + 1];
    if (b && a.kind !== b.kind) {
      const n = a.kind === 'N' ? a : b;
      const k = a.kind === 'K' ? a : b;
      set(k.field!, n.span!.value);
      i++;
    } else if (a.kind === 'N') {
      unpaired.push(a.span!);
    }
  }

  // loan request mentioned with no amount ("Shabnam ko loan chahiye")
  if (requestVerb && res.fields.loanRequest === undefined && unpaired.length === 0) {
    res.warnings.push({ code: 'loan_request_no_amount' });
  }

  // an amount with no category
  // a loose "0" / "00" says nothing; it is not worth a question
  const loose = unpaired.filter((u) => u.value !== 0);
  unpaired.length = 0;
  unpaired.push(...loose);
  if (unpaired.length) {
    const first = unpaired[0];
    if (unpaired.length > 1) res.warnings.push({ code: 'extra_amount', params: { amount: unpaired[1].value } });
    const spoken = Object.keys(res.fields).length > 0;
    if (target && target.loanLeft > 0 && res.fields.instalment === undefined && res.fields.savings === undefined) {
      res.ambiguousAmount = { amount: first.value, options: ['instalment', 'savings'] };
    } else if (target && target.loanLeft > 0 && res.fields.instalment === undefined) {
      // savings is already given; the extra amount is most likely the instalment, but ask
      res.ambiguousAmount = { amount: first.value, options: ['instalment', 'interest'] };
    } else if (res.fields.savings === undefined && spoken) {
      // she named other items and one loose amount is left: never guess which one it belongs to
      const other = (['instalment', 'interest', 'fine'] as MoneyField[]).find((f) => res.fields[f] === undefined);
      res.ambiguousAmount = { amount: first.value, options: other ? ['savings', other] : ['savings'] };
    } else if (res.fields.savings === undefined) {
      res.fields.savings = first.value;
    } else {
      res.warnings.push({ code: 'extra_amount', params: { amount: first.value } });
    }
  }
}

/** Merge a correction onto a draft: only the spoken fields replace the old ones. */
export function mergeFields(base: Partial<EntryFields> | undefined, spoken: Partial<EntryFields>): Partial<EntryFields> {
  const merged: Partial<EntryFields> = { ...(base ?? {}) };
  for (const [k, v] of Object.entries(spoken)) {
    if (v !== undefined) (merged as Record<string, unknown>)[k] = v;
  }
  if (spoken.absent === true) {
    // absent overrides everything
    return { absent: true };
  }
  if (spoken.absent === undefined && Object.keys(spoken).length && merged.absent) merged.absent = false;
  return merged;
}
