/**
 * Off-script phrases: things a mentor or a tired bookkeeper might say that we never planned for.
 * Every row must either parse to exactly the stated fields, or produce an explicit ask / non-entry intent.
 * Never a silent wrong amount.
 */
import { describe, expect, it } from 'vitest';
import { parseUtterance, type Command, type Intent } from '@/lib/parse/entry';
import type { EntryFields, WarningCode } from '@/lib/types';
import { GEETA, KAMLA, LAKSHMI, MEENA, RANI, REKHA, SHABNAM, SUNAINA, SUNITA, rosterWithLakshmi } from './voice-helpers';

const R = rosterWithLakshmi();
type F = Partial<EntryFields>;

interface Opts {
  /** highlighted member, default Sunita (has a loan) */
  cur?: number;
  /** member the entry is for (default: the highlighted one) */
  member?: number | null;
  warn?: WarningCode;
}

function run(text: string, cur = SUNITA) {
  return parseUtterance(text, { roster: R, currentMemberId: cur });
}

/** Entry with exactly these fields. */
const entries: Array<[string, F, Opts?]> = [
  // ---- filler words and politeness ------------------------------------------------------------------------
  ['haan ji to likho sunita ka sau bachat', { savings: 100 }],
  ['sunita ka sau bachat paanch sau kisht', { savings: 100, instalment: 500 }],
  ['aaj sunita ne sau bachat di', { savings: 100 }],
  ['नमस्ते सुनीता सौ बचत', { savings: 100 }],
  ['umm sau bachat', { savings: 100 }],
  ['achha sau bachat likh do', { savings: 100 }],
  ['bhai sau bachat likh do', { savings: 100 }],
  ['bhai 100 bachat likh do', { savings: 100 }],
  ['mera naam sunita hai sau bachat', { savings: 100 }],
  ['हाँ तो सुनीता जी सौ रुपये बचत और पांच सौ रुपये किस्त', { savings: 100, instalment: 500 }],
  ['सुनीता का सौ बचत', { savings: 100 }],
  ['सुनीता ने पांच सौ किस्त दी', { instalment: 500 }],
  ['सुनीता जी सौ बचत', { savings: 100 }],
  ['सुनीता दीदी सौ बचत', { savings: 100 }],
  ['aaj ki bachat sau rupaye', { savings: 100 }],
  ['bachat sau likho', { savings: 100 }],
  ['sau likho bachat', { savings: 100 }],
  ['SUNITA SAU BACHAT', { savings: 100 }],
  ['Sunita Devi sau bachat', { savings: 100 }],
  ['sunita please sau bachat', { savings: 100 }],
  ['sunita ji sau bachat aur paanch sau kisht jama kiya', { savings: 100, instalment: 500 }],
  // ---- English / Hindi mixing -----------------------------------------------------------------------------
  ['savings hundred, kisht five hundred', { savings: 100, instalment: 500 }],
  ['hundred rupees savings', { savings: 100 }],
  ['paid five hundred as installment', { instalment: 500 }],
  ['Sunita paid hundred savings and five hundred instalment', { savings: 100, instalment: 500 }],
  ['Sunita ne hundred rupees savings diye aur five hundred kisht', { savings: 100, instalment: 500 }],
  ['500 rupees fine', { fine: 500 }],
  ['fifty fine', { fine: 50 }],
  ['twenty five savings', { savings: 25 }],
  ['one thousand two hundred instalment', { instalment: 1200 }],
  ['two thousand five hundred instalment', { instalment: 2500 }],
  ['five hundred rupees kisht', { instalment: 500 }],
  ['hundred savings five hundred kisht', { savings: 100, instalment: 500 }],
  ['100 savings 500 kisht', { savings: 100, instalment: 500 }],
  ['bachat 100 aur kisht 500', { savings: 100, instalment: 500 }],
  ['100 bachat, 500 kisht', { savings: 100, instalment: 500 }],
  ['sau rupaye bachat aur paanch sau rupaye kisht', { savings: 100, instalment: 500 }],
  ['bachat do sau kisht char sau', { savings: 200, instalment: 400 }],
  ['bachat 100 kisht 500 interest 35 fine 50 loan 5000 chahiye', { savings: 100, instalment: 500, interest: 35, fine: 50, loanRequest: 5000 }],
  ['sau bachat pachas rupaye jurmana paanch sau kisht', { savings: 100, fine: 50, instalment: 500 }],
  ['sunita ka 100 bachat aur kisht 500 aur jurmana 20', { savings: 100, instalment: 500, fine: 20 }],
  ['सौ बचत पाँच सौ किस्त और पचास ब्याज', { savings: 100, instalment: 500, interest: 50 }],
  ['100 बचत 500 किस्त 10 फाइन', { savings: 100, instalment: 500, fine: 10 }],
  // ---- number forms ---------------------------------------------------------------------------------------
  ['dedh sau bachat', { savings: 150 }],
  ['dedh hazaar kisht', { instalment: 1500 }],
  ['dhai sau bachat', { savings: 250 }],
  ['dhai hazaar kisht', { instalment: 2500 }],
  ['ढाई हज़ार किस्त', { instalment: 2500 }],
  ['ढाई हजार किस्त', { instalment: 2500 }],
  ['डेढ़ हज़ार किस्त', { instalment: 1500 }],
  ['साढ़े तीन सौ किस्त', { instalment: 350 }],
  ['saadhe teen sau kisht', { instalment: 350 }],
  ['saadhe teen hazaar kisht', { instalment: 3500 }],
  ['sawa sau bachat', { savings: 125 }],
  ['sawa do sau bachat', { savings: 225 }],
  ['paune teen sau kisht', { instalment: 275 }],
  ['पौने दो हज़ार किस्त', { instalment: 1750 }],
  ['1.5 हज़ार किस्त', { instalment: 1500 }],
  ['1.5 sau bachat', { savings: 150 }],
  ['2.5 hazaar kisht', { instalment: 2500 }],
  ['0.5 hazaar bachat', { savings: 500 }],
  ['पाँच-सौ किस्त', { instalment: 500 }],
  ['paanch-sau kisht', { instalment: 500 }],
  ['500/- किस्त', { instalment: 500 }],
  ['₹500 बचत', { savings: 500 }],
  ['₹ 500 बचत', { savings: 500 }],
  ['Rs. 500 bachat', { savings: 500 }],
  ['Rs 500 savings', { savings: 500 }],
  ['rs500 bachat', { savings: 500 }],
  ['2k kisht', { instalment: 2000 }],
  ['2 k kisht', { instalment: 2000 }],
  ['2,500 kisht', { instalment: 2500 }],
  ['2500 kisht', { instalment: 2500 }],
  ['25 सौ किस्त', { instalment: 2500 }],
  ['ek sau bachat', { savings: 100 }],
  ['एक सौ बचत', { savings: 100 }],
  ['ek sau pachas bachat', { savings: 150 }],
  ['ek hazaar kisht', { instalment: 1000 }],
  ['हजार बचत', { savings: 1000 }],
  ['एक हजार बचत', { savings: 1000 }],
  ['दो हजार पांच सौ किस्त', { instalment: 2500 }],
  ['paanch sau bees kisht', { instalment: 520 }],
  ['bachat ek sau paanch', { savings: 105 }],
  ['sau paanch bachat', { savings: 105 }],
  ['chaudah sau kisht', { instalment: 1400 }],
  ['pandrah sau kisht', { instalment: 1500 }],
  ['1 hazaar 200 kisht', { instalment: 1200 }],
  ['ek lakh bachat', { savings: 100000 }],
  ['bachat 1000000', { savings: 1000000 }],
  ['० बचत', { savings: 0 }],
  ['0 bachat', { savings: 0 }],
  ['kisht 0', { instalment: 0 }],
  ['bachat bachat 100', { savings: 100 }],
  ['sau sau bachat', { savings: 100 }],
  ['सौ सौ बचत', { savings: 100 }],
  ['bachat bachat 100 kisht kisht 500', { savings: 100, instalment: 500 }],
  ['100 bachat 100 bachat', { savings: 100 }],
  // ---- STT artefacts --------------------------------------------------------------------------------------
  ['500बचत', { savings: 500 }],
  ['500kisht', { instalment: 500 }],
  ['kisht500', { instalment: 500 }],
  ['100बचत 500किस्त', { savings: 100, instalment: 500 }],
  ['५०० किस्त', { instalment: 500 }],
  ['१०० बचत ५०० किस्त', { savings: 100, instalment: 500 }],
  ['500 ki kisht', { instalment: 500 }],
  ['kisht ke 500', { instalment: 500 }],
  ['bachat ke sau', { savings: 100 }],
  ['500 रुपये की किस्त', { instalment: 500 }],
  ['बचत सौ किस्त', { savings: 100 }],
  ['kisht paanch sau', { instalment: 500 }],
  ['kisht 500 sunita', { instalment: 500 }],
  ['paanch sau bachat paanch sau kisht', { savings: 500, instalment: 500 }],
  ['  100   bachat   500  kisht  ', { savings: 100, instalment: 500 }],
  ['100 bachat\n500 kisht', { savings: 100, instalment: 500 }],
  ['100​ bachat 500‌ kisht', { savings: 100, instalment: 500 }],
  ['100 BACHAT 500 KISHT', { savings: 100, instalment: 500 }],
  ['100 Bachat, 500 Kisht.', { savings: 100, instalment: 500 }],
  ['"100 bachat" "500 kisht"', { savings: 100, instalment: 500 }],
  ['(100 bachat) (500 kisht)', { savings: 100, instalment: 500 }],
  ['100 bachat | 500 kisht', { savings: 100, instalment: 500 }],
  ['100 बचत। 500 किस्त।', { savings: 100, instalment: 500 }],
  ['sau bachat paanch sau kist', { savings: 100, instalment: 500 }],
  ['sau bachat paanch sau kisth', { savings: 100, instalment: 500 }],
  ['sau bachat paanch sau kishth', { savings: 100, instalment: 500 }],
  ['sau bachhat paanch sau kisht', { savings: 100, instalment: 500 }],
  ['sau bachat panch sau kisht', { savings: 100, instalment: 500 }],
  ['sau bachat paanch so kisht', { savings: 100, instalment: 500 }],
  ['100 bachat 500 emi', { savings: 100, instalment: 500 }],
  ['100 बचत 500 ईएमआई', { savings: 100, instalment: 500 }],
  ['35 byaj', { interest: 35 }],
  ['35 byaaj', { interest: 35 }],
  ['पैंतीस ब्याज', { interest: 35 }],
  ['सूद पैंतीस', { interest: 35 }],
  ['interest thirty five', { interest: 35 }],
  ['pachas jurmana', { fine: 50 }],
  ['jurmana pachas', { fine: 50 }],
  ['fine 50', { fine: 50 }],
  ['50 penalty', { fine: 50 }],
  ['पचास दंड', { fine: 50 }],
  // ---- other members named --------------------------------------------------------------------------------
  ['kamla ne 50 fine diya', { fine: 50 }, { member: KAMLA }],
  ['kamla ne pachas rupaye jurmana diya', { fine: 50 }, { member: KAMLA }],
  ['@3 रेखा का हजार किस्त', { instalment: 1000 }, { member: REKHA }],
  ['रेखा का हजार किस्त', { instalment: 1000 }, { member: REKHA }],
  ['rekha ji kisht 1000', { instalment: 1000 }, { member: REKHA }],
  ['reka 100 bachat', { savings: 100 }, { member: REKHA }],
  ['kamala bachat 100', { savings: 100 }, { member: KAMLA }],
  ['kamla bachat 100', { savings: 100 }, { member: KAMLA }],
  ['rani 100 bachat', { savings: 100 }, { member: RANI }],
  ['sabnam 500 kisht', { instalment: 500 }, { member: SHABNAM }],
  ['shabnam bano ne 500 kisht di', { instalment: 500 }, { member: SHABNAM }],
  ['shabnam ne do sau kisht di', { instalment: 200 }, { member: SHABNAM }],
  ['shabnam ne do sau kisht do', { instalment: 200 }, { member: SHABNAM }],
  ['geeta 100 bachat', { savings: 100 }, { member: GEETA }],
  ['gita 100 bachat', { savings: 100 }, { member: GEETA }],
  ['meena bachat 100', { savings: 100 }, { member: MEENA }],
  ['mina bachat 100', { savings: 100 }, { member: MEENA }],
  ['sunaina 100 bachat', { savings: 100 }, { member: SUNAINA }],
  ['सुनैना दीदी सौ बचत', { savings: 100 }, { member: SUNAINA }],
  ['suneeta 100 bachat', { savings: 100 }, { member: SUNITA }],
  ['sunitha 100 bachat', { savings: 100 }, { member: SUNITA }],
  ['सुनेता सौ बचत', { savings: 100 }, { member: SUNITA }],
  ['सुनिता सौ बचत', { savings: 100 }, { member: SUNITA }],
  ['100 bachat', { savings: 100 }, { cur: SUNAINA, member: SUNAINA }],
  ['500 kisht', { instalment: 500 }, { cur: SUNAINA, member: SUNAINA }],
  ['100', { savings: 100 }, { cur: SUNAINA, member: SUNAINA }],
  ['lakshmi 100 bachat', { savings: 100 }, { member: LAKSHMI }],
  ['लक्ष्मी सौ बचत', { savings: 100 }, { member: LAKSHMI }],
  ['ಲಕ್ಷ್ಮಿ ನೂರು ಉಳಿತಾಯ', { savings: 100 }, { member: LAKSHMI }],
  ['ಲಕ್ಷ್ಮಿ ಗೌಡ ಐನೂರು ಉಳಿತಾಯ', { savings: 500 }, { member: LAKSHMI }],
  // ---- absent ---------------------------------------------------------------------------------------------
  ['sunita aaj nahi aayi', { absent: true }],
  ['sunita nahin aayi', { absent: true }],
  ['sunita absent', { absent: true }],
  ['she is absent', { absent: true }],
  ['सुनीता अनुपस्थित', { absent: true }],
  ['रेखा आज नहीं आई', { absent: true }, { member: REKHA }],
  ['रेखा आज नहीं आईं', { absent: true }, { member: REKHA }],
  ['rekha absent today', { absent: true }, { member: REKHA }],
  ['rekha did not come', { absent: true }, { member: REKHA }],
  ['rekha not present', { absent: true }, { member: REKHA }],
  ['rekha didnt come', { absent: true }, { member: REKHA }],
  ['kamla gairhajir', { absent: true }, { member: KAMLA }],
  ['कमला गैरहाज़िर', { absent: true }, { member: KAMLA }],
  ['@4 मीना आज आली नाही', { absent: true }, { member: MEENA }],
  ['@4 मीना गैरहजर', { absent: true }, { member: MEENA }],
  ['@8 গীতা আজ আসেনি', { absent: true }, { member: GEETA }],
  ['@8 গীতা অনুপস্থিত', { absent: true }, { member: GEETA }],
  ['@9 ಲಕ್ಷ್ಮಿ ಗೈರು', { absent: true }, { member: LAKSHMI }],
  ['@9 ಇಂದು ಲಕ್ಷ್ಮಿ ಬಂದಿಲ್ಲ', { absent: true }, { member: LAKSHMI }],
  // ---- loan requests --------------------------------------------------------------------------------------
  ['loan 5000 chahiye', { loanRequest: 5000 }],
  ['5000 loan chahiye', { loanRequest: 5000 }],
  ['sunita ko 5000 ka loan chahiye', { loanRequest: 5000 }],
  ['shabnam ko paanch hazaar ka karz chahiye', { loanRequest: 5000 }, { member: SHABNAM }],
  ['10 हज़ार लोन चाहिए', { loanRequest: 10000 }],
  ['ten thousand loan needed', { loanRequest: 10000 }],
  ['she wants a loan of five thousand', { loanRequest: 5000 }],
  ['loan 500 kisht', { instalment: 500 }],
  ['@4 पाच हजार कर्ज हवे', { loanRequest: 5000 }, { member: MEENA }],
  ['@4 मला पाच हजार कर्ज पाहिजे', { loanRequest: 5000 }, { member: MEENA }],
  ['@8 পাঁচ হাজার টাকা ঋণ চাই', { loanRequest: 5000 }, { member: GEETA }],
  ['@9 ಲಕ್ಷ್ಮಿಗೆ ಐದು ಸಾವಿರ ಸಾಲ ಬೇಕು', { loanRequest: 5000 }, { member: LAKSHMI }],
  // ---- Marathi --------------------------------------------------------------------------------------------
  ['@4 शंभर बचत पाचशे हप्ता', { savings: 100, instalment: 500 }, { member: MEENA }],
  ['@4 मीना शंभर बचत पाचशे हप्ता', { savings: 100, instalment: 500 }, { member: MEENA }],
  ['@4 बचत दोनशे', { savings: 200 }, { member: MEENA }],
  ['@4 साडेतीनशे हप्ता', { instalment: 350 }, { member: MEENA }],
  ['@4 साडे तीनशे हप्ता', { instalment: 350 }, { member: MEENA }],
  ['@4 दीड हजार हप्ता', { instalment: 1500 }, { member: MEENA }],
  ['@4 अडीच हजार हप्ता', { instalment: 2500 }, { member: MEENA }],
  ['@4 पन्नास व्याज', { interest: 50 }, { member: MEENA }],
  ['@4 पन्नास दंड', { fine: 50 }, { member: MEENA }],
  ['@4 पाच हजार बचत', { savings: 5000 }, { member: MEENA }],
  ['@4 दोन हजार पाचशे हप्ता', { instalment: 2500 }, { member: MEENA }],
  ['@4 पंचवीस बचत', { savings: 25 }, { member: MEENA }],
  // ---- Bengali --------------------------------------------------------------------------------------------
  ['@8 গীতা একশো সঞ্চয় পাঁচশো কিস্তি', { savings: 100, instalment: 500 }, { member: GEETA }],
  ['@8 একশো সঞ্চয় পাঁচশো কিস্তি', { savings: 100, instalment: 500 }, { member: GEETA }],
  ['@8 সঞ্চয় একশো', { savings: 100 }, { member: GEETA }],
  ['@8 পঞ্চাশ সুদ', { interest: 50 }, { member: GEETA }],
  ['@8 পঞ্চাশ জরিমানা', { fine: 50 }, { member: GEETA }],
  ['@8 সাড়ে তিনশো কিস্তি', { instalment: 350 }, { member: GEETA }],
  ['@8 দেড় হাজার কিস্তি', { instalment: 1500 }, { member: GEETA }],
  ['@8 আড়াইশো কিস্তি', { instalment: 250 }, { member: GEETA }],
  ['@8 দুশো সঞ্চয়', { savings: 200 }, { member: GEETA }],
  ['@8 ১০০ সঞ্চয় ৫০০ কিস্তি', { savings: 100, instalment: 500 }, { member: GEETA }],
  ['@8 দুই হাজার সঞ্চয়', { savings: 2000 }, { member: GEETA }],
  ['@8 পঁচিশ সঞ্চয়', { savings: 25 }, { member: GEETA }],
  // ---- Kannada --------------------------------------------------------------------------------------------
  ['@9 ನೂರು ಉಳಿತಾಯ ಐನೂರು ಕಂತು', { savings: 100, instalment: 500 }, { member: LAKSHMI }],
  ['@9 ಒಂದೂವರೆ ಸಾವಿರ ಕಂತು', { instalment: 1500 }, { member: LAKSHMI }],
  ['@9 ಎರಡು ಸಾವಿರ ಉಳಿತಾಯ', { savings: 2000 }, { member: LAKSHMI }],
  ['@9 ಬಡ್ಡಿ ಮೂವತ್ತೈದು', { interest: 35 }, { member: LAKSHMI }],
  ['@9 ಐವತ್ತು ದಂಡ', { fine: 50 }, { member: LAKSHMI }],
  ['@9 ಉಳಿತಾಯ ಇನ್ನೂರು', { savings: 200 }, { member: LAKSHMI }],
  ['@9 ಲಕ್ಷ್ಮಿ ಅವರು ಐನೂರು ಕಂತು ಕಟ್ಟಿದರು', { instalment: 500 }, { member: LAKSHMI }],
  // ---- cursor on another member + loose amount for member without loan -----------------------------------------
  ['@2 100', { savings: 100 }, { member: SUNAINA }],
  ['@2 500 kisht', { instalment: 500 }, { member: SUNAINA }],
  ['@6 sau', { savings: 100 }, { member: RANI }],
  ['@6 do sau', { savings: 200 }, { member: RANI }],
];

function split(text: string, optCur?: number): { text: string; cur: number } {
  const m = /^@(\d+) ([\s\S]*)$/.exec(text);
  if (m) return { text: m[2], cur: Number(m[1]) };
  return { text, cur: optCur ?? SUNITA };
}

describe('off-script entries parse to exactly the stated fields', () => {
  for (const [raw, fields, opts] of entries) {
    const label = raw.replace(/\s+/g, ' ');
    it(label, () => {
      const { text, cur } = split(raw, opts?.cur);
      const r = run(text, cur);
      expect(r.intent).toBe('entry');
      expect(r.fields).toEqual(fields);
      expect(r.ambiguousAmount).toBeUndefined();
      expect(r.memberId).toBe(opts?.member ?? cur);
    });
  }
});

/** Not an entry, or an entry that asks. These must never produce a guessed amount. */
interface Ask {
  text: string;
  cur?: number;
  intent?: Intent;
  fields?: F;
  ambiguous?: boolean;
  amount?: number;
  warn?: WarningCode;
  cmd?: Command;
  member?: number | null;
}
const asks: Ask[] = [
  // a bare amount while she has a loan: instalment or savings?
  { text: '500', ambiguous: true, amount: 500, fields: {} },
  { text: 'सौ', ambiguous: true, amount: 100, fields: {} },
  { text: 'सौ रुपये', ambiguous: true, amount: 100, fields: {} },
  { text: 'paanch sau', ambiguous: true, amount: 500, fields: {} },
  { text: '100 जमा', ambiguous: true, amount: 100, fields: {} },
  { text: 'sunita 100', ambiguous: true, amount: 100, fields: {} },
  { text: '@3 500', ambiguous: true, amount: 500, fields: {} },
  { text: '@7 5000 loan', ambiguous: true, amount: 5000, fields: {} },
  { text: '@1 500 aur 100', ambiguous: true, amount: 500, fields: {}, warn: 'extra_amount' },
  { text: '100 200', ambiguous: true, amount: 100, fields: {}, warn: 'extra_amount' },
  // an extra loose amount next to a stated one
  { text: 'bachat 100 200', ambiguous: true, amount: 200, fields: { savings: 100 } },
  { text: 'सौ बचत पाँच सौ', ambiguous: true, amount: 500, fields: { savings: 100 } },
  { text: 'paanch sau paanch sau kisht', ambiguous: true, amount: 500, fields: { instalment: 500 } },
  { text: 'kisht 500 sau', ambiguous: true, amount: 100, fields: { instalment: 500 } },
  { text: '@2 kisht 500 sau', ambiguous: true, amount: 100, fields: { instalment: 500 } },
  // several members in one phrase
  { text: 'sunita sunaina', intent: 'unknown', fields: {}, warn: 'multiple_members' },
  { text: 'sunita ka 100 bachat sunaina ka 200 bachat', fields: { savings: 100 }, warn: 'multiple_members' },
  { text: 'sunita ne sau sunaina ne do sau', warn: 'multiple_members' },
  // a name that sounds like two members
  { text: 'suna 100 bachat', fields: { savings: 100 }, warn: 'unknown_name', ambiguous: false },
  // loan wanted, no amount
  { text: '@7 loan chahiye', intent: 'unknown', fields: {}, warn: 'loan_request_no_amount' },
  { text: '@4 कर्ज हवे', intent: 'unknown', fields: {}, warn: 'loan_request_no_amount' },
  // category with no amount
  { text: 'kisht', intent: 'unknown', fields: {} },
  { text: 'bachat', intent: 'unknown', fields: {} },
  { text: 'kisht do', intent: 'unknown', fields: {} },
  { text: 'do kisht', intent: 'unknown', fields: {} },
  { text: 'bachat de do', intent: 'unknown', fields: {} },
  { text: 'jurmana', intent: 'unknown', fields: {} },
  { text: 'ब्याज', intent: 'unknown', fields: {} },
  // zero alone says nothing
  { text: '0', intent: 'unknown', fields: {} },
  { text: '00', intent: 'unknown', fields: {} },
  { text: 'shunya', intent: 'unknown', fields: {} },
  // absurd amounts are refused, not clamped
  { text: 'bachat 99999999999999999999', intent: 'unknown', fields: {}, warn: 'non_integer' },
  { text: '5000000000000 bachat', intent: 'unknown', fields: {}, warn: 'non_integer' },
  { text: 'bachat 1.5', intent: 'unknown', fields: {}, warn: 'non_integer' },
  { text: 'saadhe teen bachat', intent: 'unknown', fields: {}, warn: 'non_integer' },
  { text: 'dedh kisht', intent: 'unknown', fields: {}, warn: 'non_integer' },
  // nothing useful
  { text: '', intent: 'empty' },
  { text: '   ', intent: 'empty' },
  { text: '...', intent: 'empty' },
  { text: '!!!???', intent: 'empty' },
  { text: 'hmm', intent: 'unknown', fields: {} },
  { text: 'kya bol rahe ho', intent: 'unknown', fields: {} },
  { text: 'what is the weather today', intent: 'unknown', fields: {} },
  { text: 'testing testing one two three', fields: {}, ambiguous: true },
  { text: 'सुनीता', intent: 'unknown', fields: {} },
  { text: 'सुनीता जी', intent: 'unknown', fields: {} },
  { text: '😀 🙏', intent: 'empty' },
  // yes / no
  { text: 'haan', intent: 'confirm' },
  { text: 'haan ji', intent: 'confirm' },
  { text: 'ji haan', intent: 'confirm' },
  { text: 'haan sahi hai', intent: 'confirm' },
  { text: 'theek hai', intent: 'confirm' },
  { text: 'ठीक है', intent: 'confirm' },
  { text: 'सही है', intent: 'confirm' },
  { text: 'yes', intent: 'confirm' },
  { text: 'ok', intent: 'confirm' },
  { text: 'bilkul', intent: 'confirm' },
  { text: '@4 बरोबर', intent: 'confirm' },
  { text: '@4 होय', intent: 'confirm' },
  { text: '@8 হ্যাঁ', intent: 'confirm' },
  { text: '@8 ঠিক আছে', intent: 'confirm' },
  { text: '@9 ಹೌದು', intent: 'confirm' },
  { text: 'nahi', intent: 'reject', fields: {} },
  { text: 'nahin', intent: 'reject', fields: {} },
  { text: 'galat hai', intent: 'reject', fields: {} },
  { text: 'sahi nahi', intent: 'reject', fields: {} },
  { text: 'सही नहीं', intent: 'reject', fields: {} },
  { text: 'no', intent: 'reject', fields: {} },
  { text: 'wrong', intent: 'reject', fields: {} },
  { text: 'nahi kisht 400', intent: 'reject', fields: { instalment: 400 } },
  { text: 'nahin bachat 200', intent: 'reject', fields: { savings: 200 } },
  { text: 'नहीं किस्त 400', intent: 'reject', fields: { instalment: 400 } },
  { text: 'no, savings 200', intent: 'reject', fields: { savings: 200 } },
  { text: '@4 नाही', intent: 'reject', fields: {} },
  { text: '@4 नको', intent: 'reject', fields: {} },
  { text: '@8 না', intent: 'reject', fields: {} },
  { text: '@8 ভুল', intent: 'reject', fields: {} },
  { text: '@9 ಇಲ್ಲ', intent: 'reject', fields: {} },
  { text: '@9 ತಪ್ಪು', intent: 'reject', fields: {} },
  // commands
  { text: 'agla', intent: 'command', cmd: 'next' },
  { text: 'next', intent: 'command', cmd: 'next' },
  { text: 'agla member', intent: 'command', cmd: 'next' },
  { text: 'अगला', intent: 'command', cmd: 'next' },
  { text: 'skip', intent: 'command', cmd: 'next' },
  { text: 'pichhla', intent: 'command', cmd: 'back' },
  { text: 'पिछला', intent: 'command', cmd: 'back' },
  { text: 'back', intent: 'command', cmd: 'back' },
  { text: 'meeting khatam', intent: 'command', cmd: 'end' },
  { text: 'meeting khatam karo', intent: 'command', cmd: 'end' },
  { text: 'मीटिंग खत्म', intent: 'command', cmd: 'end' },
  { text: 'end meeting', intent: 'command', cmd: 'end' },
  { text: '@4 पुढे', intent: 'command', cmd: 'next' },
  { text: '@4 मागे', intent: 'command', cmd: 'back' },
  { text: '@4 मीटिंग संपले', intent: 'command', cmd: 'end' },
  { text: '@8 পরের', intent: 'command', cmd: 'next' },
  { text: '@8 আগের', intent: 'command', cmd: 'back' },
  { text: '@8 মিটিং শেষ', intent: 'command', cmd: 'end' },
  { text: '@9 ಮುಂದೆ', intent: 'command', cmd: 'next' },
  { text: '@9 ಹಿಂದೆ', intent: 'command', cmd: 'back' },
  { text: '@9 ಮೀಟಿಂಗ್ ಮುಗಿಯಿತು', intent: 'command', cmd: 'end' },
];

describe('off-script asks, refusals and non-entries (never a guessed amount)', () => {
  for (const a of asks) {
    it(`${JSON.stringify(a.text)}${a.intent ? ' -> ' + a.intent : ''}${a.ambiguous ? ' -> asks' : ''}`, () => {
      const { text, cur } = split(a.text, a.cur);
      const r = run(text, cur);
      if (a.intent) expect(r.intent).toBe(a.intent);
      if (a.fields) expect(r.fields).toEqual(a.fields);
      if (a.ambiguous) {
        expect(r.ambiguousAmount, 'must ask which category').toBeDefined();
        if (a.amount !== undefined) expect(r.ambiguousAmount?.amount).toBe(a.amount);
        expect(r.ambiguousAmount!.options.length).toBeGreaterThanOrEqual(2);
      } else if (a.ambiguous === false) {
        expect(r.ambiguousAmount).toBeUndefined();
      }
      if (a.warn) expect(r.warnings.map((w) => w.code)).toContain(a.warn);
      if (a.cmd) expect(r.command).toBe(a.cmd);
      if (a.member !== undefined) expect(r.memberId).toBe(a.member);
    });
  }
});

describe('cash answers (mode cash)', () => {
  const cash: Array<[string, number | null]> = [
    ['500', 500],
    ['paanch sau', 500],
    ['do hazaar paanch sau', 2500],
    ['ढाई हज़ार', 2500],
    ['₹ 1,200', 1200],
    ['do', 2],
    ['kuch nahi', null],
    ['pata nahi', null],
    ['', null],
  ];
  for (const [t, v] of cash) {
    it(`${JSON.stringify(t)} -> ${v}`, () => {
      const r = parseUtterance(t, { roster: R, currentMemberId: SUNITA, mode: 'cash' });
      if (v === null) expect(r.cashAmount).toBeUndefined();
      else {
        expect(r.intent).toBe('cash');
        expect(r.cashAmount).toBe(v);
      }
    });
  }
});

describe('every phrase list is large enough', () => {
  it('has at least 200 phrases', () => {
    expect(entries.length + asks.length + 9).toBeGreaterThanOrEqual(200);
  });
});
