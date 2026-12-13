/**
 * Receipt number for a confirmed entry: 6 digits taken from the hash of the LATEST 'entry' chain record for
 * (meeting, member). Digits, not letters, because it is spoken in five languages and typed on keypad phones.
 *
 * It is derived, not stored: a re-saved (corrected) entry appends a new chain record, so its receipt changes and
 * the old one stops matching. verifyReceipt() also re-checks the whole group chain, so an entry row edited behind
 * the app's back makes every receipt of that group fail (the live row no longer matches its chain record).
 */
export type ReceiptLang = 'hi' | 'mr' | 'bn' | 'kn' | 'en';

/** Pack languages (te, ta, ...) have no reviewed receipt word yet: they hear the English label, with an English voice. */
export function receiptLang(lang: string): ReceiptLang {
  return (['hi', 'mr', 'bn', 'kn', 'en'] as string[]).includes(lang) ? (lang as ReceiptLang) : 'en';
}

/** 6 decimal digits from a chain hash (first 48 bits mod 1e6), zero-padded. */
export function receiptFromHash(hash: string): string {
  const n = parseInt(hash.slice(0, 12), 16) % 1_000_000;
  return String(n).padStart(6, '0');
}

/** "472913" -> "472 913" */
export function formatReceipt(code: string): string {
  return code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
}

/** What a person typed: keep digits only. Returns null unless exactly 6 digits. */
export function normalizeReceipt(v: unknown): string | null {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const d = String(v).replace(/[\s-]/g, '');
  return /^\d{6}$/.test(d) ? d : null;
}

// mr/bn/kn words: needs native review
export const RECEIPT_WORD: Record<ReceiptLang, string> = {
  hi: 'रसीद नंबर',
  mr: 'पावती क्रमांक', // needs native review
  bn: 'রসিদ নম্বর', // needs native review
  kn: 'ರಸೀದಿ ಸಂಖ್ಯೆ', // needs native review
  en: 'Receipt number',
};

/** Words to speak: the label, then the digits in groups of three ("472, 913"), digits separated so TTS reads each one. */
export function receiptSpeech(code: string, lang: ReceiptLang): string {
  const group = (s: string) => s.split('').join(' ');
  return `${RECEIPT_WORD[lang] ?? RECEIPT_WORD.hi}. ${group(code.slice(0, 3))}. ${group(code.slice(3))}.`;
}
