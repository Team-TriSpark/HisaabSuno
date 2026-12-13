/**
 * "Same as usual" resolution. The parser only flags `usual: true`; the layer that knows the member and the group
 * (service.ts on the server, offline/preview.ts in the browser) calls this to fill the amounts.
 * Meaning: savings = the group's weekly saving, instalment = her usual instalment (0 with no loan). Nothing else.
 * Amounts she actually said win. If the weekly saving is unknown (0) and she did not say savings, ask: never guess.
 */
import type { EntryFields, GroupInfo, RosterMember, Warning } from '../types';

export type UsualResult = { ok: true; fields: Partial<EntryFields> } | { ok: false; warning: Warning };

export function applyUsual(
  spoken: Partial<EntryFields>,
  member: Pick<RosterMember, 'usualInstalment' | 'loanLeft'>,
  group: Pick<GroupInfo, 'weeklySaving'>,
): UsualResult {
  const weekly = group.weeklySaving > 0 ? group.weeklySaving : 0;
  if (spoken.savings === undefined && weekly === 0) return { ok: false, warning: { code: 'usual_no_saving' } };
  const usualInstalment = member.loanLeft > 0 && member.usualInstalment > 0 ? member.usualInstalment : 0;
  return {
    ok: true,
    fields: {
      ...spoken,
      savings: spoken.savings ?? weekly,
      instalment: spoken.instalment ?? usualInstalment,
    },
  };
}
