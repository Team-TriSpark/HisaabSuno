/**
 * The parse preview, run in the browser when /api/meetings/[id]/parse cannot be reached (no network).
 * It mirrors previewEntry() in src/lib/service.ts line for line, using the same pure modules (parser, ledger,
 * read-back), with the roster and entries the meeting screen already holds. So the read-back she hears offline
 * is exactly what the server would have said, and the "हाँ" confirm still guards every save.
 * tests/offline-preview.test.ts checks the two agree phrase by phrase.
 */
import { completeFields, entryWarnings, projectBalances } from '../ledger';
import { mergeFields, parseUtterance, type ParseResult } from '../parse/entry';
import { applyUsual } from '../parse/usual';
import { buildReadback, warningText, warningTextEn } from '../readback';
import type { EntryFields, GroupInfo, RosterMember, Warning } from '../types';
import type { PreviewInput, PreviewResult } from '../service';

export interface LocalState {
  group: GroupInfo;
  members: RosterMember[];
  /** entries already saved in this meeting (only memberId matters here) */
  entries: Array<{ memberId: number }>;
}

/** Thrown for the same inputs the server answers with 4xx. */
export class LocalPreviewError extends Error {}

const texts = (ws: Warning[]) => ws.map((w) => ({ hi: warningText(w), en: warningTextEn(w) }));

function emptyPreview(parse: ParseResult | null, current: RosterMember): PreviewResult {
  return {
    parse,
    memberId: current.id,
    member: current,
    fields: null,
    projected: null,
    warnings: parse?.warnings ?? [],
    warningTexts: texts(parse?.warnings ?? []),
    readback: null,
    needs: null,
  };
}

export function previewLocal(state: LocalState, input: PreviewInput): PreviewResult {
  const { group, members, entries } = state;
  const current = members.find((m) => m.id === input.memberId);
  if (!current) throw new LocalPreviewError('unknown member');

  let parse: ParseResult | null = null;
  let targetId: number | null = current.id;
  let spoken: Partial<EntryFields>;
  let base = input.base;
  let needs: PreviewResult['needs'] = null;
  const extraWarnings: Warning[] = [];

  if (input.fields) {
    spoken = input.fields;
    base = undefined;
  } else {
    parse = parseUtterance(input.text ?? '', { roster: members, currentMemberId: current.id });
    if (parse.intent !== 'entry' && parse.intent !== 'reject') return emptyPreview(parse, current);
    targetId = parse.memberId;
    spoken = parse.fields;
    extraWarnings.push(...parse.warnings);
    if (parse.nameMatch.status === 'ambiguous') needs = 'name';
    else if (parse.ambiguousAmount) needs = 'amount-category';
    if (parse.usual && parse.intent === 'entry' && !needs && targetId !== null) {
      const u = applyUsual(spoken, members.find((m) => m.id === targetId) ?? current, group);
      if (!u.ok) return { ...emptyPreview(parse, current), warnings: [...extraWarnings, u.warning], warningTexts: texts([...extraWarnings, u.warning]) };
      spoken = u.fields;
    }
    if (targetId !== current.id) base = undefined;
    if (parse.intent === 'reject' && !Object.keys(spoken).length) return emptyPreview(parse, current);
    if (parse.intent === 'entry' && !Object.keys(spoken).length && !needs) return emptyPreview(parse, current);
  }

  const merged = input.fields ? spoken : mergeFields(base, spoken);
  const fields = completeFields(merged);
  if (needs || targetId === null) {
    return { ...emptyPreview(parse, current), memberId: targetId, fields, needs, warnings: extraWarnings, warningTexts: texts(extraWarnings) };
  }
  const member = members.find((m) => m.id === targetId) ?? current;
  if (!fields.absent && fields.instalment > member.loanLeft) {
    const amount = fields.instalment - member.loanLeft;
    const capped = { ...fields, instalment: member.loanLeft };
    const toSavings = { ...capped, savings: fields.savings + amount };
    const w: Warning[] = [
      ...extraWarnings,
      member.loanLeft > 0 ? { code: 'instalment_exceeds_loan', params: { loanLeft: member.loanLeft } } : { code: 'instalment_no_loan' },
    ];
    return {
      ...emptyPreview(parse, member),
      memberId: member.id,
      fields,
      needs: 'excess-instalment',
      warnings: w,
      warningTexts: texts(w),
      excess: { amount, loanLeft: member.loanLeft, instalment: fields.instalment, toSavings, capped },
    };
  }
  const projected = projectBalances(member, fields);
  const warnings = [...extraWarnings, ...entryWarnings(member, fields, { group, alreadyEntered: entries.some((e) => e.memberId === member.id) })];
  const readback = buildReadback({ member, entry: fields, projected, warnings, lang: input.uiLang === 'en' ? 'en' : undefined });
  return { parse, memberId: member.id, member, fields, projected, warnings, warningTexts: texts(warnings), readback, needs: null };
}
