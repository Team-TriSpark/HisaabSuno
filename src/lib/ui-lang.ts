/**
 * Screen language: 'hi' (Hindi labels with a small English line, the default) or 'en' (English only).
 * Stored in the hs_ui cookie; the root layout puts it on <html data-ui>, and CSS hides the Hindi line in 'en'.
 * This module is safe on the client; the server reads the cookie through ui-lang-server.ts.
 */
export type UiLang = 'hi' | 'en';
export const UI_COOKIE = 'hs_ui';

export const isUiLang = (v: unknown): v is UiLang => v === 'hi' || v === 'en';

/** Client: the current screen language (from <html data-ui>). */
export function getUiLang(): UiLang {
  if (typeof document === 'undefined') return 'hi';
  return document.documentElement.dataset.ui === 'en' ? 'en' : 'hi';
}

/** Client: switch and remember for a year. */
export function setUiLang(lang: UiLang): void {
  document.cookie = `${UI_COOKIE}=${lang}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  document.documentElement.dataset.ui = lang;
  document.documentElement.lang = lang === 'en' ? 'en' : 'hi';
}

/** Speech-recognition language for the screen language: hi-IN also hears Hinglish and English digits. */
export const listenLang = (lang: UiLang) => (lang === 'en' ? 'en-IN' : 'hi-IN');
