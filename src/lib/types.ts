/** Shared plain types. No runtime code here. */

/** Read-back language. 'en' is used when the screen is switched to English. */
export type Lang = 'hi' | 'mr' | 'bn' | 'kn' | 'en';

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
  | 'extra_amount';

export interface Warning {
  code: WarningCode;
  /** numbers or short strings used by the message templates */
  params?: Record<string, number | string>;
}

export interface ProjectedBalances {
  savings: number;
  loanLeft: number;
}
