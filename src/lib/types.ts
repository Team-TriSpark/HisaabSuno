/** Shared plain types. No runtime code here. */

/** The five languages whose tables live in the shared parser and read-back files. */
export type CoreLang = 'hi' | 'mr' | 'bn' | 'kn' | 'en';
/**
 * Languages that come as a language pack (src/lib/lang/packs/<code>.ts, see docs/ADDING_A_LANGUAGE.md). The codes are
 * listed here ahead of their packs so adding a pack never edits this file. A code with no registered pack is not
 * offered in any picker and falls back to Hindi sentences if it ever reaches the read-back.
 */
export type PackLang = 'te' | 'ta' | 'ml' | 'gu' | 'pa' | 'od';
/** Read-back language. 'en' is used when the screen is switched to English. */
export type Lang = CoreLang | PackLang;

/** The money fields of one member's entry for one meeting. Rupees, whole numbers. */
export interface EntryFields {
  savings: number;
  instalment: number;
  interest: number;
  fine: number;
  loanRequest: number;
  absent: boolean;
}

export const EMPTY_FIELDS: EntryFields = {
  savings: 0,
  instalment: 0,
  interest: 0,
  fine: 0,
  loanRequest: 0,
  absent: false,
};

export type MoneyField = 'savings' | 'instalment' | 'interest' | 'fine' | 'loanRequest';
export const MONEY_FIELDS: MoneyField[] = ['savings', 'instalment', 'interest', 'fine', 'loanRequest'];

/** What the parser needs to know about a member. */
export interface RosterMember {
  id: number;
  rollNo: number;
  nameHi: string;
  nameEn: string;
  /** Name in the read-back language when it is not Devanagari (e.g. Bengali). Optional. */
  nameLocal?: string | null;
  lang: Lang;
  savings: number;
  loanLeft: number;
  usualInstalment: number;
}

export interface GroupInfo {
  id: number;
  name: string;
  weeklySaving: number;
}

export type WarningCode =
  | 'instalment_differs'
  | 'instalment_exceeds_loan'
  | 'savings_differs'
  | 'not_said'
  | 'instalment_no_loan'
  | 'already_entered'
  | 'big_amount'
  | 'unknown_name'
  | 'multiple_members'
  | 'non_integer'
  | 'duplicate_field'
  | 'loan_request_no_amount'
  | 'extra_amount'
  | 'usual_no_saving';

export interface Warning {
  code: WarningCode;
  /** numbers or short strings used by the message templates */
  params?: Record<string, number | string>;
}

export interface ProjectedBalances {
  savings: number;
  loanLeft: number;
}
