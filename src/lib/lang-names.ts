import type { Lang } from "./types";

/** Each read-back language named in its own script. */
export const LANG_NAME: Record<Lang, string> = {
  hi: "हिंदी",
  mr: "मराठी",
  bn: "বাংলা",
  kn: "ಕನ್ನಡ",
  en: "English",
};

/** The chip text for a member's language, or null for Hindi (the default, so no chip). */
export function langChipLabel(lang: Lang | null | undefined): string | null {
  if (!lang || lang === "hi") return null;
  return LANG_NAME[lang] ?? null;
}
