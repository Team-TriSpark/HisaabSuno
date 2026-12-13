/**
 * Keyword tables for the entry parser. All entries go through tokenize()/canon() at load time, so
 * Devanagari nukta/chandrabindu variants and roman spelling variants collapse to one key.
 */
import { tokenize } from './normalize';
import { EXTRA_PACKS } from '../lang/packs';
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
    'बचत bachat bachhat bachaat bachta bchat saving savings sevings सेविंग सेविंग्स सेविंग् ' +
    'সঞ্চয় সঞ্চয়ের সঞ্চয়ে সেভিংস সেভিংস সেভিং ' +
    'ಉಳಿತಾಯ ಉಳಿತಾಯದ ಉಳಿತಾಯಕ್ಕೆ ಸೇವಿಂಗ್ಸ್ ಸೇವಿಂಗ್ ಸೇವಿಂಗ್ಸ',
  instalment:
    'किस्त किश्त किस्ते किश्ते कीस्त हप्तो kisht kist kisth kishth kisst kiste kishte kishat installment installments instalment instalments emi ईएमआई ईएमआइ इंस्टॉलमेंट इंस्टालमेंट हप्ता हप्ते हप्त्याचा हप्त्याचे ' +
    'কিস্তি কিস্তির কিস্তিতে কিস্তী কিসতি ইএমআই ' +
    'ಕಂತು ಕಂತಿನ ಕಂತಿನಲ್ಲಿ ಕಂತ ಕಿಸ್ತು ಕಿಸ್ತ ಇಎಂಐ',
  interest:
    'ब्याज व्याज बियाज byaj byaaj biyaj beyaj vyaj सूद सुद sood sud interest intrest इंटरेस्ट ' +
    'সুদ সুদের সুদে ইন্টারেস্ট ಬಡ್ಡಿ ಬಡ್ಡಿಯ ಬಡ್ಡಿಗೆ ಇಂಟರೆಸ್ಟ್',
  fine:
    'फाइन फ़ाइन fine fain जुर्माना जुरमाना jurmana jurmaana दंड दण्ड dand penalty पेनल्टी penlti ' +
    'জরিমানা জরিমানার ফাইন ' +
    'ದಂಡ ದಂಡವನ್ನು ಫೈನ್ ಫೈನು',
});

/** Loan words. Only meaningful together with a request verb. */
export const LOAN_WORDS = set(
  'लोन loan lon कर्ज़ कर्ज karz karj ऋण rin कर्जाची कर्जाचे ' + 'ঋণ ঋণের লোন ধার ' + 'ಸಾಲ ಸಾಲವನ್ನು ಸಾಲದ ಲೋನ್ ಲೋನು',
);
/** Request verbs. */
export const REQUEST_WORDS = set(
  'चाहिए चाहिये चाहिएं chahiye chahie chaiye chahiyen chahiyeh चाहता चाहती chahta chahti लेना लेनी लेने lena leni lene मांगता मांगती mangta mangti मांग मांगना mang mangna ' +
    'हवे हवा हवी हव्या पाहिजे पाहिजेत मागितले मागते मागितला ' +
    'চাই চাইছেন চেয়েছেন চায় দরকার লাগবে নেবেন নিতে ' +
    'ಬೇಕು ಬೇಕಾಗಿದೆ ಬೇಕಿದೆ ಬೇಕಾಗಿದ್ದಾರೆ ಕೇಳಿದ್ದಾರೆ ಕೇಳಿದರು ಕೇಳು ಬೇಕಂತೆ ' +
    'need needs needed want wants wanted requested request asked asks zaroorat jarurat ज़रूरत जरूरत ' +
    'legi lega lenge lungi लेगी लेगा लेंगे लूंगी mangi manga mange मांगी मांगा माँगा मांगे',
);

export const REJECT_WORDS = set(
  'नहीं नही nahi nahin nai na ना no nope galat ghalat गलत wrong ' +
    'नाही नको चुकीचे चुकीचा not didnt dont isnt wasnt hasnt never ' +
    'না নয় ভুল নাহ ' +
    'ಇಲ್ಲ ಬೇಡ ತಪ್ಪು ಅಲ್ಲ ಇಲ್ಲಾ',
);
export const CONFIRM_WORDS = set(
  'हाँ हां हा haan han ha haa hanji सही sahi ठीक thik theek yes yep yeah yup ok okay okk ji जी correct right bilkul बिल्कुल बिलकुल pakka पक्का done confirm ' +
    'होय हो बरोबर ' +
    'হ্যাঁ হ্যা হাঁ ঠিক ঠিকই বেশ ' +
    'ಹೌದು ಸರಿ ಸರಿಯಾಗಿದೆ ಆಯ್ತು ಆಯಿತು ಓಕೆ ಹೂಂ',
);

export const COMMAND_NEXT = set(
  'अगला अगली अगले agla agli agle next aage आगे skip पुढे पुढचा पुढची पुढचे পরের পরবর্তী সামনে এগিয়ে ಮುಂದೆ ಮುಂದಿನ ಮುಂದಕ್ಕೆ',
);
export const COMMAND_BACK = set('पिछला पिछली पिछले pichhla pichla pichhle pichhli back previous पीछे peeche मागे मागचा मागची আগের পেছনে পিছনে ফিরে ಹಿಂದೆ ಹಿಂದಿನ ಹಿಂದಕ್ಕೆ');
export const COMMAND_END_VERBS = set('खत्म ख़त्म khatam khatm समाप्त samapt band बंद end finish finished complete over संपले संपली संपला संपवा শেষ সমাপ্ত ಮುಗಿಯಿತು ಮುಗಿದಿದೆ ಮುಗಿಸಿ ಮುಗಿಸು ಅಂತ್ಯ');
export const MEETING_WORDS = set('मीटिंग meeting মিটিং ಮೀಟಿಂಗ್ ಮೀಟಿಂಗ ಸಭೆ सभा');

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
    'bhai भाई mera meri मेरा मेरी naam नाम likh likho likhiye likhna लिख लिखो लिखिए लिखना achha accha अच्छा arey arre अरे umm um hmm uh',
    'मला तुम्ही त्यांनी त्यांना यांना आम्ही माझे माझा आमची',
    'ला चे ची चा आहे आहेत होते दिले दिली भरले भरली आणि व आता कृपया एकूण सुद्धा पण',
    'আজ আজকে এর কে টাকা ও এবং আছে ছিল দিয়েছেন দিয়েছে দিলেন দিল জমা দিদি বৌদি মোট আর আবার এখন কিন্তু সব তার তাঁর কত',
    'ಇಂದು ಇವತ್ತು ಈ ಅವರು ಅವರ ಅವರಿಗೆ ಕೊಟ್ಟರು ಕೊಟ್ಟಿದ್ದಾರೆ ಕಟ್ಟಿದರು ಕಟ್ಟಿದ್ದಾರೆ ಜಮಾ ಮಾಡಿದರು ಮಾಡಿದ್ದಾರೆ ಮತ್ತು ಹಾಗೂ ಒಟ್ಟು ರೂಪಾಯಿ ರೂಪಾಯಿಗಳು ರೂ ಇದೆ ಆಗಿದೆ ಇದ್ದಾರೆ ಅಕ್ಕ ಅಕ್ಕಾ ಅಮ್ಮ ತಂಗಿ ದಯವಿಟ್ಟು ಈಗ ಇನ್ನು ಸಹ ಕೂಡ ಅಷ್ಟೇ',
  ].join(' '),
);

/** Word-order helper words that are fine inside a name-less command phrase. */
export const COMMAND_FILLERS = set(
  'member सदस्य sadasya please plz kijiye कीजिए karo करो jao जाओ ab अब aur और go जाइए करा कृपया সদস্য দয়া করে করুন করো ಸದಸ್ಯ ಸದಸ್ಯರು ದಯವಿಟ್ಟು ಮಾಡಿ ಮಾಡು',
);

/** Tokens that start a form of "to come" (आना), used for "nahi aayi" (did not come). */
export function isComeForm(tok: string): boolean {
  if (/^[a-z]+$/.test(tok)) return /^(a|ai|ay|ayi|aye|ayin|ae|aaye|aya|ayee|aei|ayie)$/.test(tok) || tok === 'ayin' || /^(come|came|coming|present|attend|attended|here|hajir|hazir|haajir)$/.test(tok);
  return /^आ(ई|यी|ए|ये|या|ईं|यीं|ईन|ली|ले|ला)?$/.test(tok);
}

/** Multi-word absent markers from language packs (each a token sequence), filled where the packs are joined in. */
export const ABSENT_PHRASES: string[][] = [];

/** Single-token absent markers. */
export const ABSENT_WORDS = set('absent एब्सेंट अबसेंट गैरहाज़िर गैरहाजिर gairhajir gairhaazir anupasthit अनुपस्थित गैरहजर ' +
    'আসেনি আসেননি অনুপস্থিত গরহাজির অ্যাবসেন্ট ' +
    'ಗೈರು ಗೈರುಹಾಜರು ಗೈರುಹಾಜರಿ ಅನುಪಸ್ಥಿತ ಬಂದಿಲ್ಲ ಬರಲಿಲ್ಲ ಬಂದಿಲ್ಲವೆ ಅಬ್ಸೆಂಟ್');

// ---- language packs (src/lib/lang/packs): their words join the lists above -------------------------------------------
// Added last and never over an existing key, so a pack cannot change what a word already means.
for (const p of EXTRA_PACKS) {
  const w = p.words;
  for (const field of ['savings', 'instalment', 'interest', 'fine'] as const) {
    for (const t of set(w[field])) if (!CATEGORY.has(t)) CATEGORY.set(t, field);
  }
  const join = (target: Set<string>, words: string) => {
    for (const t of set(words)) target.add(t);
  };
  join(LOAN_WORDS, w.loan);
  join(REQUEST_WORDS, w.request);
  join(REJECT_WORDS, w.reject);
  join(CONFIRM_WORDS, w.confirm);
  join(COMMAND_NEXT, w.next);
  join(COMMAND_BACK, w.back);
  join(COMMAND_END_VERBS, w.endVerbs);
  join(MEETING_WORDS, w.meeting);
  join(STOPWORDS, w.stop);
  join(COMMAND_FILLERS, w.commandFillers);
  join(ABSENT_WORDS, w.absent);
  for (const p of w.absentPhrases ?? []) {
    const seq = p.split(/\s+/).filter(Boolean).flatMap((x) => tokenize(x));
    if (seq.length > 1) ABSENT_PHRASES.push(seq);
  }
}

export const BIG_AMOUNT = 50000;

export type CategoryField = Extract<MoneyField, 'savings' | 'instalment' | 'interest' | 'fine'>;

/**
 * "Same as usual": she paid what she always pays. Each phrase is a token sequence; longest first, so
 * "same as usual" goes before "usual". The parser removes the phrase and flags `usual`; it never sets amounts.
 */
const USUAL_SOURCES = [
  'हमेशा जैसा', 'पहले जैसा', 'हर बार जैसा', 'रोज़ जैसा', 'रोज जैसा', 'हमेशा की तरह', 'पहले की तरह',
  // the -e / -i forms ("हमेशा जैसे") are how people often say it, and how Saaras writes it (13 Dec, live)
  'हमेशा जैसे', 'हमेशा जैसी', 'पहले जैसे', 'पहले जैसी', 'हर बार जैसे', 'रोज़ जैसे', 'रोज जैसे', 'हमेशा वाला', 'हमेशा वाले',
  'hamesha jaisa', 'hamesha jaise', 'hamesha jaisi', 'humesha jaisa', 'humesha jaise', 'hamesha wala', 'hamesha wale',
  'har bar jaisa', 'har baar jaisa', 'pehle jaisa', 'pehle jaise', 'roz jaisa', 'same as usual', 'as usual', 'usual',
  'नेहमीप्रमाणे', 'नेहमी प्रमाणे',
  'আগের মতো', 'আগের মত', 'প্রতিবারের মতো', 'প্রতিবারের মত',
  'ಯಾವಾಗಲೂ ಹಾಗೆ', 'ಎಂದಿನಂತೆ',
];
export const USUAL_PHRASES: string[][] = USUAL_SOURCES.map((p) => tokenize(p))
  .filter((s) => s.length > 0)
  .sort((a, b) => b.length - a.length);
