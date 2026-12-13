/**
 * The server half of the speech-to-text chain: Wispr Flow -> Sarvam Saaras (in STT_ORDER order, only engines with a
 * key). Each engine gets a hard timeout; an error or a timeout moves on to the next. The result says which engine
 * answered and how every attempt went, so the client can keep its health record. The browser engine is the client's
 * own last stage and is not here.
 *
 * Pure apart from the injected fetch and clock, so the fallback logic is unit-tested with fakes.
 */
import { SarvamError, sarvamTranscribe } from '../sarvam';
import { anyKeySet, withSarvamKey } from './key-pool';
import { clipSeconds, markSarvamOutOfCredit, reserve } from './budget';
import { parseSttOrder } from './order';
import { WisprError, wisprTranscribe } from './wispr';

export const STT_TIMEOUT_MS = 8000;

export type ServerSttEngine = 'wispr' | 'sarvam';

export interface SttAttempt {
  engine: ServerSttEngine;
  ok: boolean;
  /** how long this engine took (to answer or to fail) */
  ms: number;
  /** HTTP status of the failure, when there was one */
  status?: number;
  /** budget: the day's Sarvam allowance is used up (SARVAM_STT_SECONDS_PER_DAY), so it was not called */
  error?: 'timeout' | 'http' | 'unsupported' | 'network' | 'empty' | 'budget';
}

export interface SttOutcome {
  transcript: string;
  engine: ServerSttEngine;
  ms: number;
  tried: SttAttempt[];
}

export class SttChainError extends Error {
  constructor(
    public status: number,
    public tried: SttAttempt[],
  ) {
    super('stt unavailable');
  }
}

export interface SttEnv {
  WISPR_API_KEY?: string;
  SARVAM_API_KEY?: string;
  SARVAM_API_KEYS?: string;
  STT_ORDER?: string;
  SARVAM_STT_SECONDS_PER_DAY?: string;
  /** "unknown" (default: Sarvam detects the language), "request" (use the screen language), or a fixed tag. */
  SARVAM_STT_LANG?: string;
}

/**
 * The language Sarvam is told to listen for. The screen language is only Hindi or English, but the bookkeeper may speak
 * Marathi, Kannada, Telugu...: told "hi-IN", Saaras rewrote those as Hindi words (bench, 82 clips: 62.2% right, 11
 * confident-wrong). Left to detect the language it scored 95.1% with 1 confident-wrong. So detection is the default.
 */
export function sarvamListenLang(requested: string, env: Pick<SttEnv, 'SARVAM_STT_LANG'>): string {
  const set = (env.SARVAM_STT_LANG ?? '').trim();
  if (!set || set === 'unknown') return 'unknown';
  return set === 'request' ? requested : set;
}

/** Server engines that have a key, in STT_ORDER order. `want` (from the client) narrows the list, never widens it. */
export function serverSttEngines(env: SttEnv, want?: string[]): ServerSttEngine[] {
  const keyed = (e: ServerSttEngine) => (e === 'wispr' ? Boolean((env.WISPR_API_KEY ?? '').trim()) : anyKeySet(env as Record<string, string | undefined>));
  const order = parseSttOrder(env.STT_ORDER).filter((e): e is ServerSttEngine => e !== 'browser' && keyed(e));
  if (!want?.length) return order;
  const allowed = new Set(want);
  return order.filter((e) => allowed.has(e));
}

export interface RunSttInput {
  file: Blob;
  /** BCP-47, e.g. "hi-IN" */
  lang: string;
  hints?: string[];
  env: SttEnv;
  /** which server engines the client wants (default: all keyed ones, in order) */
  want?: string[];
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  now?: () => number;
}

function classify(e: unknown): Pick<SttAttempt, 'status' | 'error'> {
  if (e instanceof WisprError) return e.status === 415 ? { status: 415, error: 'unsupported' } : { status: e.status, error: 'http' };
  if (e instanceof SarvamError) return { status: e.status, error: 'http' };
  const name = (e as { name?: string } | null)?.name;
  if (name === 'TimeoutError' || name === 'AbortError') return { error: 'timeout' };
  return { error: 'network' };
}

/**
 * Try each keyed engine in order and return the first non-empty transcript. An engine that answers with silence is
 * given a second opinion by the next engine (cheap, and engines differ), but if nobody hears anything the answer is ''
 * (she said nothing). Throws SttChainError when every engine failed: status = the last HTTP status, else 502; 503 when
 * no engine has a key.
 */
export async function runStt(input: RunSttInput): Promise<SttOutcome> {
  const f = input.fetchImpl ?? fetch;
  const now = input.now ?? Date.now;
  const timeout = input.timeoutMs ?? STT_TIMEOUT_MS;
  const engines = serverSttEngines(input.env, input.want);
  if (!engines.length) throw new SttChainError(503, []);

  const tried: SttAttempt[] = [];
  let silent: { engine: ServerSttEngine; ms: number } | null = null;
  let seconds: number | null = null;
  for (const engine of engines) {
    const t0 = now();
    let refund: (() => void) | null = null;
    if (engine === 'sarvam') {
      seconds ??= await clipSeconds(input.file);
      refund = reserve('stt', seconds, input.env as Record<string, string | undefined>, now());
      if (!refund) {
        tried.push({ engine, ok: false, ms: 0, status: 429, error: 'budget' });
        continue;
      }
    }
    const signal = AbortSignal.timeout(timeout);
    try {
      const text =
        engine === 'wispr'
          ? await wisprTranscribe(input.file, input.lang, (input.env.WISPR_API_KEY ?? '').trim(), { hints: input.hints, fetchImpl: f, signal })
          : await withSarvamKey(
              (key) => sarvamTranscribe(input.file, sarvamListenLang(input.lang, input.env), key, f, { hints: input.hints, signal }),
              input.env as Record<string, string | undefined>,
              now,
            );
      const ms = now() - t0;
      if (text) {
        tried.push({ engine, ok: true, ms });
        return { transcript: text, engine, ms, tried };
      }
      tried.push({ engine, ok: true, ms, error: 'empty' });
      silent ??= { engine, ms };
    } catch (e) {
      refund?.();
      const why = classify(e);
      if (engine === 'sarvam' && why.status === 402) markSarvamOutOfCredit(now());
      tried.push({ engine, ok: false, ms: now() - t0, ...why });
    }
  }
  if (silent) return { transcript: '', engine: silent.engine, ms: silent.ms, tried };
  const status = [...tried].reverse().find((a) => a.status && a.status !== 415)?.status;
  throw new SttChainError(status && status >= 400 && status < 600 ? status : 502, tried);
}
