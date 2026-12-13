/**
 * Recognition hints for the speech engine: the roster's names and the money words of the language, so Sarvam
 * (`keyterms`, saaras:v4) and Wispr (`dictionary_context`) bias toward "Sunaina", "किश्त" instead of look-alikes.
 * Sarvam takes at most 50 terms of up to 64 characters; names come first because they are the hardest words.
 */
import { isCoreLang, packFor } from '../lang/registry';
import type { CoreLang, Lang } from '../types';

const MONEY_WORDS: Record<CoreLang, string[]> = {
  hi: ['बचत', 'किश्त', 'किस्त', 'ब्याज', 'जुर्माना', 'लोन', 'कर्ज़', 'रुपये', 'गैरहाज़िर', 'हाँ', 'नहीं', 'अगली', 'पिछली'],
  mr: ['बचत', 'हप्ता', 'व्याज', 'दंड', 'कर्ज', 'रुपये', 'गैरहजर', 'हो', 'नाही', 'पुढची'],
  bn: ['সঞ্চয়', 'কিস্তি', 'সুদ', 'জরিমানা', 'ঋণ', 'টাকা', 'অনুপস্থিত', 'হ্যাঁ', 'না', 'পরের'],
  kn: ['ಉಳಿತಾಯ', 'ಕಂತು', 'ಬಡ್ಡಿ', 'ದಂಡ', 'ಸಾಲ', 'ರೂಪಾಯಿ', 'ಗೈರು', 'ಹೌದು', 'ಇಲ್ಲ', 'ಮುಂದಿನ'],
  en: ['savings', 'instalment', 'interest', 'fine', 'loan', 'rupees', 'absent', 'yes', 'no', 'next'],
};

export interface HintMember {
  nameHi: string;
  nameEn: string;
  nameLocal?: string | null;
}

/** First names (Devanagari, English, local script), then the money words of `lang` and of Hindi; deduped, max 50. */
export function sttHints(members: HintMember[], lang: Lang = 'hi'): string[] {
  const out: string[] = [];
  const add = (s: string | null | undefined) => {
    const t = (s ?? '').trim().split(/\s+/)[0]?.slice(0, 64);
    if (t && !out.includes(t)) out.push(t);
  };
  for (const m of members) {
    add(m.nameHi);
    add(m.nameEn);
    add(m.nameLocal);
  }
  const own = isCoreLang(lang) ? MONEY_WORDS[lang] : (packFor(lang)?.hints ?? []);
  for (const w of [...own, ...(lang === 'hi' ? [] : MONEY_WORDS.hi)]) if (!out.includes(w)) out.push(w);
  return out.slice(0, 50);
}
