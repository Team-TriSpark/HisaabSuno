import { DEMO_MEMBERS } from '@/lib/demo';
import type { RosterMember } from '@/lib/types';

/** Demo roster with ids 1..8 in roll order. */
export function roster(): RosterMember[] {
  return DEMO_MEMBERS.map((m, i) => ({
    id: i + 1,
    rollNo: i + 1,
    nameHi: m.nameHi,
    nameEn: m.nameEn,
    nameLocal: m.nameLocal ?? null,
    lang: m.lang,
    savings: m.savings,
    loanLeft: m.loanLeft,
    usualInstalment: m.usualInstalment,
  }));
}

export const SUNITA = 1;
export const SUNAINA = 2;
export const REKHA = 3;
export const MEENA = 4;
export const KAMLA = 5;
export const RANI = 6;
export const SHABNAM = 7;
export const GEETA = 8;
