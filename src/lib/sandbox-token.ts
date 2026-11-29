/** Shared by the proxy (no Node APIs) and the server: the cookie that names a browser's demo copy. */
export const SANDBOX_COOKIE = 'hs_sb';

export function isSandboxToken(v: string | undefined | null): v is string {
  return typeof v === 'string' && /^[a-f0-9]{32}$/.test(v);
}
