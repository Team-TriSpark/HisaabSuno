/** Demo group loaded on first start and by "Reset demo". Source: docs/SPEC.md section 5. */
import type { Lang } from './types';

export const DEMO_GROUP = { name: 'Jai Maa Durga SHG', weeklySaving: 100 };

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
];
