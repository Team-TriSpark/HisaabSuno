/** Demo group loaded on first start and by "Reset demo". Source: docs/SPEC.md section 5. */
import type { Lang } from './types';

import type { ClusterSpec, HistoryPlan } from './history';

export const DEMO_GROUP = { name: 'Jai Maa Durga SHG', weeklySaving: 100, village: 'Rampur' };

/** The demo group's checker (maker-checker close): the pradhan, PIN shown on stage in the close dialog. */
export const DEMO_CHECKER = { role: 'president', pin: '2468' } as const;

/**
 * The demo group's twelve past weekly meetings (week 0 = oldest, 11 = newest; member index = position in
 * DEMO_MEMBERS). The book is built backwards from the balances below, so it always ends on exactly those numbers.
 *  - Rani (5) joined in week 4 and was absent in week 8; she saved 50 in weeks 6 and 10.
 *  - Meena (3) was fined 20 in week 5 for coming late.
 *  - Shabnam (6) missed an instalment in week 6 and paid double in week 7 (the late instalment); Kamla (4) did the same in 3 and 4.
 *  - Sunaina (1) saved only 50 in week 9.
 *  - Cash was 10 short in week 2 and 5 extra in week 8.
 *  - Lakshmi (8) was paid a loan of 3000 in the newest meeting (the one loan disbursed).
 */
export const DEMO_PLAN: HistoryPlan = {
  weeks: 12,
  joinWeek: { 5: 4 },
  loanStart: { 8: 11 },
  week: {
    2: { cashDiff: -10 },
    3: { skipInstalment: [4] },
    4: { doubleInstalment: [4] },
    5: { fines: { 3: 20 } },
    6: { skipInstalment: [6], shortSavings: { 5: 50 } },
    7: { doubleInstalment: [6] },
    8: { absent: [5], cashDiff: 5 },
    9: { shortSavings: { 1: 50 } },
    10: { shortSavings: { 5: 50 } },
  },
};

/** Five shared read-only groups for the CRP cluster view. Seeded once, never per browser. */
export const CLUSTER_GROUPS: ClusterSpec[] = [
  { name: 'Sai Krupa SHG', village: 'Hosahalli', weeklySaving: 100, seed: 11, quality: 'A', members: 8, nameOffset: 0 },
  { name: 'Lakshmi Mahila Sangha', village: 'Kanakapura', weeklySaving: 50, seed: 23, quality: 'B', members: 7, nameOffset: 7 },
  { name: 'Navodaya Swayam Sahayata', village: 'Channapatna', weeklySaving: 100, seed: 37, quality: 'C', members: 9, nameOffset: 14 },
  { name: 'Ekta Mahila Mandal', village: 'Maddur', weeklySaving: 50, seed: 41, quality: 'B', members: 8, nameOffset: 21 },
  { name: 'Jyoti SHG', village: 'Ramanagara', weeklySaving: 100, seed: 53, quality: 'A', members: 7, nameOffset: 27 },
];

export interface DemoMember {
  nameHi: string;
  nameEn: string;
  nameLocal?: string;
  savings: number;
  loanLeft: number;
  usualInstalment: number;
  lang: Lang;
}

export const DEMO_MEMBERS: DemoMember[] = [
  { nameHi: 'सुनीता देवी', nameEn: 'Sunita Devi', savings: 2300, loanLeft: 3500, usualInstalment: 500, lang: 'hi' },
  { nameHi: 'सुनैना कुमारी', nameEn: 'Sunaina Kumari', savings: 1800, loanLeft: 0, usualInstalment: 0, lang: 'hi' },
  { nameHi: 'रेखा यादव', nameEn: 'Rekha Yadav', savings: 2000, loanLeft: 6000, usualInstalment: 1000, lang: 'hi' },
  { nameHi: 'मीना पाटिल', nameEn: 'Meena Patil', savings: 1500, loanLeft: 0, usualInstalment: 0, lang: 'mr' },
  { nameHi: 'कमला देवी', nameEn: 'Kamla Devi', savings: 2600, loanLeft: 2000, usualInstalment: 500, lang: 'hi' },
  { nameHi: 'रानी कुमारी', nameEn: 'Rani Kumari', savings: 900, loanLeft: 0, usualInstalment: 0, lang: 'hi' },
  { nameHi: 'शबनम बानो', nameEn: 'Shabnam Bano', savings: 1700, loanLeft: 4000, usualInstalment: 500, lang: 'hi' },
  { nameHi: 'गीता महतो', nameEn: 'Geeta Mahato', nameLocal: 'গীতা মাহাতো', savings: 1200, loanLeft: 0, usualInstalment: 0, lang: 'bn' },
  { nameHi: 'लक्ष्मी गौड़ा', nameEn: 'Lakshmi Gowda', nameLocal: 'ಲಕ್ಷ್ಮಿ ಗೌಡ', lang: 'kn', savings: 1600, loanLeft: 3000, usualInstalment: 500 },
];
