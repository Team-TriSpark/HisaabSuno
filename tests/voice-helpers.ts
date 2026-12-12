import { roster } from './helpers';
import type { RosterMember } from '@/lib/types';

export * from './helpers';

/**
 * Demo roster plus Lakshmi Gowda (Kannada), id 9. Local to the voice tests so they do not depend on the
 * backend's demo seed; the real demo group gets her from src/lib/demo.ts.
 */
export const LAKSHMI = 9;
export function rosterWithLakshmi(): RosterMember[] {
  return [
    ...roster(),
    {
      id: LAKSHMI,
      rollNo: 9,
      nameHi: 'लक्ष्मी गौड़ा',
      nameEn: 'Lakshmi Gowda',
      nameLocal: 'ಲಕ್ಷ್ಮಿ ಗೌಡ',
      lang: 'kn',
      savings: 1200,
      loanLeft: 0,
      usualInstalment: 0,
    },
  ];
}
