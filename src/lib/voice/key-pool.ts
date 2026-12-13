/**
 * Several Sarvam keys, used one after another. Keys come from SARVAM_API_KEYS (comma, space or newline separated) and
 * the older single SARVAM_API_KEY; duplicates count once.
 *
 * One key is used until Sarvam refuses it; then the next one takes over:
 * - 402 (no credit left; also a 429/403 whose body names quota or credit, see sarvamErrorFrom): that key rests for 6 hours (long enough for a finale; a top-up is picked up afterwards).
 * - 401 / 403 (wrong or revoked key): it rests for 24 hours.
 * - 429 (too many requests): it rests for 30 seconds, and the same request goes to the next key.
 * Sarvam does not bill a refused call, so moving a request to the next key costs nothing extra. Timeouts and 5xx are
 * NOT retried on another key: the audio may already have been processed (and billed), and the chain falls back to the
 * free browser engine instead.
 *
 * State is per server process, in memory. A key that is out of credit is found again on the first call after a
 * restart, which costs one refused (unbilled) request.
 */
import { SarvamError } from '../sarvam';

type Env = Record<string, string | undefined>;

export const REST_MS: Record<number, number> = {
  402: 6 * 60 * 60 * 1000,
  401: 24 * 60 * 60 * 1000,
  403: 24 * 60 * 60 * 1000,
  429: 30 * 1000,
};

const g = globalThis as unknown as { __hisaabKeyRest?: Map<string, { until: number; status: number }> };
const rest = (g.__hisaabKeyRest ??= new Map());

/** Every configured key, in order, without duplicates. */
export function sarvamKeys(env: Env = process.env): string[] {
  const raw = `${env.SARVAM_API_KEYS ?? ''}\n${env.SARVAM_API_KEY ?? ''}`;
  const out: string[] = [];
  for (const k of raw.split(/[\s,;]+/)) {
    const t = k.trim();
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

/** Keys that are not resting now, in order. */
export function liveKeys(env: Env = process.env, now = Date.now()): string[] {
  return sarvamKeys(env).filter((k) => (rest.get(k)?.until ?? 0) <= now);
}

export function anyKeySet(env: Env = process.env): boolean {
  return sarvamKeys(env).length > 0;
}

/** True when keys are set but every one of them is out of credit (402) right now. */
export function allKeysOutOfCredit(env: Env = process.env, now = Date.now()): boolean {
  const keys = sarvamKeys(env);
  return keys.length > 0 && keys.every((k) => {
    const r = rest.get(k);
    return !!r && r.until > now && r.status === 402;
  });
}

/**
 * Run one paid Sarvam call with the first live key; on 402/401/403/429 rest that key and try the next. Throws the last
 * refusal when every key refused, or SarvamError(402) when no key is live at all.
 */
export async function withSarvamKey<T>(call: (key: string) => Promise<T>, env: Env = process.env, now: () => number = Date.now): Promise<T> {
  const keys = liveKeys(env, now());
  if (!keys.length) {
    // 402 only when every key is really out of credit; keys resting after a 429 or a bad key are not "no credit"
    // (a 402 here switches Sarvam off for 10 minutes in budget.ts)
    const status = !sarvamKeys(env).length ? 503 : allKeysOutOfCredit(env, now()) ? 402 : 429;
    throw new SarvamError(status, 'no Sarvam key available');
  }
  let last: SarvamError | null = null;
  for (const key of keys) {
    try {
      return await call(key);
    } catch (e) {
      if (e instanceof SarvamError && REST_MS[e.status]) {
        rest.set(key, { until: now() + REST_MS[e.status], status: e.status });
        last = e;
        continue;
      }
      throw e;
    }
  }
  throw last ?? new SarvamError(402, 'no Sarvam key available');
}

/** For /api/voice: how many keys, and how many are usable now. Never the keys themselves. */
export function keyPoolInfo(env: Env = process.env, now = Date.now()): { keys: number; live: number } {
  return { keys: sarvamKeys(env).length, live: liveKeys(env, now).length };
}

/** Test helper. */
export function resetKeyPool(): void {
  rest.clear();
}
