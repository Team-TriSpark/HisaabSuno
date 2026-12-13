/**
 * Lookups over the registered language packs: which languages exist, their speech tags and names. Pure data, safe on
 * the client and the server. The five core languages (hi, mr, bn, kn, en) keep their tables in the shared files; a
 * pack language is whatever packs/index.ts lists.
 */
import type { CoreLang, Lang, PackLang } from '../types';
import type { LangPack, PackWords } from './pack';
import { EXTRA_PACKS } from './packs';

export const CORE_LANGS: CoreLang[] = ['hi', 'mr', 'bn', 'kn', 'en'];

const BY_CODE = new Map<string, LangPack>();
for (const p of EXTRA_PACKS) {
  if (BY_CODE.has(p.code) || (CORE_LANGS as string[]).includes(p.code)) throw new Error(`language pack "${p.code}" is registered twice`);
  BY_CODE.set(p.code, p);
}

/** The pack of a language, or undefined for a core language and for a code whose pack is not registered yet. */
export function packFor(lang: string | null | undefined): LangPack | undefined {
  return lang ? BY_CODE.get(lang) : undefined;
}

export function isCoreLang(lang: string): lang is CoreLang {
  return (CORE_LANGS as string[]).includes(lang);
}

/** Every language a member can have today: the core five, then the registered packs in registry order. */
export const REGISTERED_LANGS: Lang[] = [...CORE_LANGS, ...EXTRA_PACKS.map((p) => p.code)];

export function isRegisteredLang(lang: unknown): lang is Lang {
  return typeof lang === 'string' && (REGISTERED_LANGS as string[]).includes(lang);
}

const CORE_TAG: Record<CoreLang, string> = { hi: 'hi-IN', mr: 'mr-IN', bn: 'bn-IN', kn: 'kn-IN', en: 'en-IN' };
const PACK_CODES: PackLang[] = ['te', 'ta', 'ml', 'gu', 'pa', 'od'];

/**
 * Speech tag (Sarvam's spelling) for every Lang. A pack sets its own; a pack code that is not registered yet gets
 * the plain `<code>-IN` so nothing indexes into undefined.
 */
export const SPEECH_TAGS: Record<Lang, string> = {
  ...CORE_TAG,
  ...(Object.fromEntries(PACK_CODES.map((c) => [c, BY_CODE.get(c)?.bcp47 ?? `${c}-IN`])) as Record<PackLang, string>),
};

/** The pack that speaks this tag ("te-IN", "te_in" or the bare code "te"), if any. */
export function packForTag(tag: string): LangPack | undefined {
  const t = tag.replace('_', '-').toLowerCase();
  return EXTRA_PACKS.find((p) => p.bcp47.toLowerCase() === t || p.code === t || p.browserTag?.toLowerCase() === t);
}

/** The tag the browser's speech engines know for a Sarvam tag. Only Odia differs (od-IN -> or-IN). */
export function browserSpeechTag(tag: string): string {
  return packForTag(tag)?.browserTag ?? tag;
}

/** Space-joined words of one concept over every pack, for the shared word lists. */
export function packWords(pick: (w: PackWords) => string): string {
  return EXTRA_PACKS.map((p) => pick(p.words)).join(' ');
}
