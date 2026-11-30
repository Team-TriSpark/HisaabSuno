import { cookies } from 'next/headers';
import { UI_COOKIE, isUiLang, type UiLang } from './ui-lang';

/** Server components: the screen language from the hs_ui cookie ('hi' when unset). */
export async function uiLang(): Promise<UiLang> {
  try {
    const v = (await cookies()).get(UI_COOKIE)?.value;
    return isUiLang(v) ? v : 'hi';
  } catch {
    return 'hi';
  }
}
