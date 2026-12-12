/** Shared by the proxy (no Node APIs) and the server: the cookie that names a browser's demo copy. */
export const SANDBOX_COOKIE = 'hs_sb';
/** Names the real group (created with a code and PIN) this browser has opened. Real groups live in the real store. */
export const REAL_COOKIE = 'hs_rg';

export function isSandboxToken(v: string | undefined | null): v is string {
  return typeof v === 'string' && /^[a-f0-9]{32}$/.test(v);
}
