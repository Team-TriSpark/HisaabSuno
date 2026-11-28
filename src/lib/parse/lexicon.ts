/**
 * Keyword tables for the entry parser. All entries go through tokenize()/canon() at load time, so
 * Devanagari nukta/chandrabindu variants and roman spelling variants collapse to one key.
 */
import { tokenize } from './normalize';
import type { MoneyField } from '../types';

function set(words: string): Set<string> {
  const out = new Set<string>();
  for (const w of words.split(/\s+/).filter(Boolean)) for (const t of tokenize(w)) out.add(t);
  return out;
}

function map(entries: Record<string, string>): Map<string, string> {
  const out = new Map<string, string>();
  for (const [value, words] of Object.entries(entries)) {
    for (const w of words.split(/\s+/).filter(Boolean)) for (const t of tokenize(w)) out.set(t, value);
  }
  return out;
}

/** Category keywords. Value = field name. Loan words are handled separately (they need a request verb). */
export const CATEGORY = map({
  savings:
    'बचत bachat bachhat bachaat bachta bchat saving savings sevings सेविंग सेविंग्स सेविंग्',
  instalment:
    'किस्त किश्त किस्ते किश्ते कीस्त kisht kist kisth kishth kisst kiste kishte kishat installment installments instalment instalments emi ईएमआई ईएमआइ इंस्टॉलमेंट इंस्टालमेंट',
  interest:
    'ब्याज व्याज बियाज byaj byaaj biyaj beyaj vyaj सूद सुद sood sud interest intrest इंटरेस्ट',
  fine: 'फाइन फ़ाइन fine fain जुर्माना जुरमाना jurmana jurmaana दंड दण्ड dand penalty पेनल्टी penlti',
});

/** Loan words. Only meaningful together with a request verb. */
export const LOAN_WORDS = set('लोन loan lon कर्ज़ कर्ज karz karj ऋण rin');
/** Request verbs. */
export const REQUEST_WORDS = set(
  'चाहिए चाहिये चाहिएं chahiye chahie chaiye chahiyen chahiyeh चाहता चाहती chahta chahti लेना लेनी लेने lena leni lene मांगता मांगती mangta mangti मांग मांगना mang mangna',
);

export const REJECT_WORDS = set('नहीं नही nahi nahin nai na ना no nope galat ghalat गलत wrong');
export const CONFIRM_WORDS = set(
  'हाँ हां हा haan han ha haa hanji सही sahi ठीक thik theek yes yep yeah yup ok okay okk ji जी correct right bilkul बिल्कुल बिलकुल pakka पक्का done confirm',
);

export const COMMAND_NEXT = set('अगला अगली अगले agla agli agle next aage आगे skip');
export const COMMAND_BACK = set('पिछला पिछली पिछले pichhla pichla pichhle pichhli back previous पीछे peeche');
export const COMMAND_END_VERBS = set('खत्म ख़त्म khatam khatm समाप्त samapt band बंद end finish finished complete over');
export const MEETING_WORDS = set('मीटिंग meeting');

/** Fillers that never carry meaning and are never names. */
export const STOPWORDS = set(
  [
    'आज aaj ने ne को ko का ka की ki के ke जमा jama दिया दिए दी दिये diya diye di dia kiya kiye किया किए',
    'रुपये रुपए रुपया रुपैया rupaye rupay rupaya rupiya rupee rupees rs rupaiye',
    'और aur or है hai hain हैं था tha थी thi ho हो',
    'ये ye yeh वो wo vo बस bas सिर्फ sirf total कुल kul भी bhi से se में mein me मैं mai',
    'जी ji दीदी didi ताई tai बाई bai बहन behen ben bhabhi भाभी देवी devi कुमारी kumari',
    'हमने humne मैंने maine उसने usne उन्होंने unhone अब ab अभी abhi',
    'the a an of and for her she has paid pay gave give given deposit deposited also with is was it to please',
    'kuch कुछ bar बार',
  ].join(' '),
);

/** Word-order helper words that are fine inside a name-less command phrase. */
export const COMMAND_FILLERS = set('member सदस्य sadasya please plz kijiye कीजिए karo करो jao जाओ ab अब aur और go जाइए');

/** Tokens that start a form of "to come" (आना), used for "nahi aayi" (did not come). */
export function isComeForm(tok: string): boolean {
  if (/^[a-z]+$/.test(tok)) return /^(a|ai|ay|ayi|aye|ayin|ae|aaye|aya|ayee|aei|ayie)$/.test(tok) || tok === 'ayin';
  return /^आ(ई|यी|ए|ये|या|ईं|यीं|ईन)?$/.test(tok);
}

/** Single-token absent markers. */
export const ABSENT_WORDS = set('absent एब्सेंट अबसेंट गैरहाज़िर गैरहाजिर gairhajir gairhaazir anupasthit अनुपस्थित');

export const BIG_AMOUNT = 50000;

export type CategoryField = Extract<MoneyField, 'savings' | 'instalment' | 'interest' | 'fine'>;
