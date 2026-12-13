/**
 * "Why did it ask?": plain-words explanation of which rule fired, Hindi and English, for the small panel under a
 * question or a warning. Pure and deterministic: it only re-states what the parser and ledger already decided.
 * The line always starts with what was heard, then the rule, then (for questions) that nothing was guessed.
 */
import { formatIndian } from './readback';
import type { PreviewResult } from './service';
import type { RosterMember, Warning, WarningCode } from './types';

export interface WhyLine {
  hi: string;
  en: string;
}

const first = (s: string) => s.trim().split(/\s+/)[0] ?? '';

function heardLine(heard: string): { hi: string; en: string } {
  const h = heard.trim();
  return h ? { hi: `सुना: '${h}'`, en: `Heard: '${h}'` } : { hi: 'कुछ सुनाई नहीं दिया', en: 'Heard nothing' };
}

function join(heard: string, hi: string, en: string): WhyLine {
  const h = heardLine(heard);
  return { hi: `${h.hi} → ${hi}`, en: `${h.en} → ${en}` };
}

/** Rule text for each warning code (14 codes). */
const WARNING_RULE: Record<WarningCode, (p: Record<string, number | string>) => WhyLine> = {
  instalment_differs: (p) => ({
    hi: `किस्त उनकी आम किस्त (${fmt(p.usual)}) से अलग है। अलग रकम पर पूछा जाता है।`,
    en: `The instalment differs from her usual one (${fmt(p.usual)}). Any different amount is flagged.`,
  }),
  instalment_exceeds_loan: (p) => ({
    hi: `किस्त बाकी लोन (${fmt(p.loanLeft)}) से ज़्यादा है। लोन से ज़्यादा किस्त नहीं ली जाती।`,
    en: `The instalment is more than the loan left (${fmt(p.loanLeft)}). It cannot go past the loan.`,
  }),
  savings_differs: (p) => ({
    hi: `बचत ग्रुप की हफ्ते की बचत (${fmt(p.weekly)}) से अलग है।`,
    en: `Savings differ from the group's weekly saving (${fmt(p.weekly)}).`,
  }),
  not_said: (p) => ({
    hi: `${p.what === 'both' ? 'बचत और किस्त' : p.what === 'savings' ? 'बचत' : 'किस्त'} नहीं बोली गई, इसलिए 0 माना गया।`,
    en: `${p.what === 'both' ? 'Savings and instalment were' : p.what === 'savings' ? 'Savings was' : 'Instalment was'} not said, so it counts as 0.`,
  }),
  instalment_no_loan: () => ({
    hi: 'किस्त बोली गई, पर इनका कोई लोन बाकी नहीं है।',
    en: 'An instalment was said, but she has no loan left.',
  }),
  already_entered: () => ({
    hi: 'इस मीटिंग में इनकी एंट्री पहले हो चुकी है। नई एंट्री पुरानी की जगह लेगी।',
    en: 'She already has an entry in this meeting. The new one replaces it.',
  }),
  big_amount: (p) => ({
    hi: `${fmt(p.amount)} बड़ी रकम है (50,000 से ऊपर), इसलिए दोबारा जाँचने को कहा।`,
    en: `${fmt(p.amount)} is a large amount (over 50,000), so please double-check.`,
  }),
  unknown_name: (p) => ({
    hi: `नाम '${p.heard}' सूची के किसी सदस्य से नहीं मिला, इसलिए चुने हुए सदस्य की एंट्री मानी गई।`,
    en: `The name '${p.heard}' matches nobody in the roster, so the highlighted member is used.`,
  }),
  multiple_members: () => ({
    hi: 'एक ही वाक्य में कई सदस्यों के नाम सुने। एक बार में एक सदस्य ही लिखा जाता है।',
    en: 'Several members were named in one phrase. One member is entered at a time.',
  }),
  non_integer: () => ({
    hi: 'रकम में दशमलव या अधूरा अंक सुना। रुपये पूरे होने चाहिए।',
    en: 'The amount had a decimal or a half-heard digit. Amounts must be whole rupees.',
  }),
  duplicate_field: () => ({
    hi: 'एक ही चीज़ (जैसे बचत) दो बार, अलग रकम के साथ सुनी। आख़िरी रकम ली गई।',
    en: 'The same item (e.g. savings) was said twice with different amounts. The last one is used.',
  }),
  loan_request_no_amount: () => ({
    hi: 'लोन की माँग सुनी, पर उसकी रकम नहीं सुनी।',
    en: 'A loan request was heard, but no amount for it.',
  }),
  extra_amount: (p) => ({
    hi: `${fmt(p.amount)} की रकम के साथ कोई शब्द (बचत, किस्त…) नहीं था, इसलिए उसे नहीं जोड़ा।`,
    en: `The amount ${fmt(p.amount)} had no word like savings or instalment, so it was left out.`,
  }),
  usual_no_saving: () => ({
    hi: "'हमेशा जैसा' के लिए ग्रुप की हफ्ते की बचत तय होनी चाहिए, वह 0 है। अंदाज़ा नहीं लगाया।",
    en: "'Same as usual' needs the group's weekly saving, which is not set. Nothing was guessed.",
  }),
};

function fmt(v: number | string | undefined): string {
  return typeof v === 'number' ? formatIndian(v) : String(v ?? '');
}

/** One line per warning on the read-back card. */
export function whyWarnings(warnings: Warning[]): WhyLine[] {
  return warnings.map((w) => WARNING_RULE[w.code](w.params ?? {}));
}

/** The line for a question (needs = name / amount-category / excess-instalment). null when nothing was asked. */
export function whyNeeds(preview: Pick<PreviewResult, 'needs' | 'parse' | 'excess'>, members: RosterMember[]): WhyLine | null {
  const heard = preview.parse?.transcript ?? '';
  if (preview.needs === 'name') {
    const ids = preview.parse?.nameMatch.candidates ?? [];
    const ms = ids.map((id) => members.find((m) => m.id === id)).filter((m): m is RosterMember => !!m);
    return join(
      heard,
      `नाम ${ms.length === 2 ? 'दो' : 'कई'} सदस्यों से मिलता है: ${ms.map((m) => first(m.nameHi)).join(', ')}। अंदाज़ा नहीं लगाया।`,
      `the name sounds like ${ms.length === 2 ? 'two' : 'several'} members: ${ms.map((m) => first(m.nameEn)).join(', ')}. Nothing was guessed.`,
    );
  }
  if (preview.needs === 'amount-category') {
    const a = preview.parse?.ambiguousAmount;
    const amt = a ? ` ${fmt(a.amount)}` : '';
    return join(
      heard,
      `रकम${amt} के साथ बचत या किस्त जैसा कोई शब्द नहीं था, और इन पर लोन है। अंदाज़ा नहीं लगाया।`,
      `the amount${amt} came with no word like savings or instalment, and she has a loan. Nothing was guessed.`,
    );
  }
  if (preview.needs === 'excess-instalment') {
    const x = preview.excess;
    const hi = x
      ? `किस्त (${fmt(x.instalment)}) बाकी लोन (${fmt(x.loanLeft)}) से ${fmt(x.amount)} ज़्यादा है। फ़ालतू रकम कहाँ जाए, आप चुनें।`
      : 'किस्त बाकी लोन से ज़्यादा है। फ़ालतू रकम कहाँ जाए, आप चुनें।';
    const en = x
      ? `the instalment (${fmt(x.instalment)}) is ${fmt(x.amount)} more than the loan left (${fmt(x.loanLeft)}). You choose where the extra goes.`
      : 'the instalment is more than the loan left. You choose where the extra goes.';
    return join(heard, hi, en);
  }
  return null;
}

/** An unclear transcript: nothing usable was understood. */
export function whyUnclear(heard: string): WhyLine {
  return join(
    heard,
    'इसमें कोई नाम या रकम समझ नहीं आई, इसलिए कुछ नहीं लिखा।',
    'no name or amount could be made out, so nothing was written.',
  );
}

/** Everything to explain for a preview: the question if one was asked, else its warnings. */
export function whyAsked(preview: PreviewResult, members: RosterMember[]): WhyLine[] {
  const q = whyNeeds(preview, members);
  if (q) return [q];
  return whyWarnings(preview.warnings);
}
