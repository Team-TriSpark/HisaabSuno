import { isCoreLang, packFor, REGISTERED_LANGS } from "./lang/registry";
import type { CoreLang, Lang } from "./types";

const CORE_NAME: Record<CoreLang, { native: string; en: string }> = {
  hi: { native: "हिंदी", en: "Hindi" },
  mr: { native: "मराठी", en: "Marathi" },
  bn: { native: "বাংলা", en: "Bengali" },
  kn: { native: "ಕನ್ನಡ", en: "Kannada" },
  en: { native: "English", en: "English" },
};

/** A language named in its own script and in English. null when its language pack is not registered. */
export function langName(lang: Lang | null | undefined): { native: string; en: string } | null {
  if (!lang) return null;
  if (isCoreLang(lang)) return CORE_NAME[lang];
  return packFor(lang)?.names ?? null;
}

/**
 * Each read-back language named in its own script: the five built in, plus every registered language pack.
 * A pack code with no pack yet has no entry.
 */
export const LANG_NAME: Partial<Record<Lang, string>> = Object.fromEntries(
  REGISTERED_LANGS.map((l) => [l, langName(l)!.native]),
);

/** What a language picker lists: only languages that can really be parsed and read back, in registry order. */
export const LANG_OPTIONS: Array<{ code: Lang; native: string; en: string }> = REGISTERED_LANGS.map((code) => ({
  code,
  ...langName(code)!,
}));

/** The chip text for a member's language, or null for Hindi (the default, so no chip). */
export function langChipLabel(lang: Lang | null | undefined): string | null {
  if (!lang || lang === "hi") return null;
  return LANG_NAME[lang] ?? null;
}
