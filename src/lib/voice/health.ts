/**
 * Voice health record (client side): the last 20 voice calls, which engine made them, how long they took and whether
 * they worked. The voice chip reads it so a mentor can SEE "Wispr failed twice, Sarvam took over, 640 ms".
 *
 * A plain module-level store with subscribe/getSnapshot, so React can read it with useSyncExternalStore
 * (see useVoiceHealth.ts) and tests can read it without React. Nothing is persisted and no audio or text is kept.
 */

export type CallKind = 'stt' | 'tts';

export interface HealthCall {
  /** ms since epoch */
  t: number;
  kind: CallKind;
  /** "wispr" | "sarvam" | "browser" */
  engine: string;
  /** latency in ms; null when it cannot be measured (the browser recogniser listens while she speaks) */
  ms: number | null;
  ok: boolean;
  /** short reason on failure: "timeout", "http 429", "network", "unsupported", "no-voice" */
  error?: string;
}

export interface EngineStats {
  engine: string;
  calls: number;
  failures: number;
  /** median latency over the calls that have one */
  p50: number | null;
  lastError?: string;
}

export interface HealthSnapshot {
  /** newest last, at most 20 */
  calls: HealthCall[];
  byEngine: EngineStats[];
  /** engine of the most recent successful call of each kind */
  active: { stt: string | null; tts: string | null };
  /** true when the most recent call of that kind failed */
  degraded: { stt: boolean; tts: boolean };
}

export const HEALTH_SIZE = 20;

let calls: HealthCall[] = [];
let snapshot: HealthSnapshot = compute(calls);
const listeners = new Set<() => void>();

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

/** Pure: stats for a list of calls. Exported for tests. */
export function summarize(list: HealthCall[]): HealthSnapshot {
  return compute(list);
}

function compute(list: HealthCall[]): HealthSnapshot {
  const names = [...new Set(list.map((c) => c.engine))];
  const byEngine = names.map((engine) => {
    const mine = list.filter((c) => c.engine === engine);
    const failed = mine.filter((c) => !c.ok);
    return {
      engine,
      calls: mine.length,
      failures: failed.length,
      p50: median(mine.filter((c) => c.ok && c.ms !== null).map((c) => c.ms as number)),
      lastError: failed.length ? failed[failed.length - 1].error : undefined,
    };
  });
  const last = (kind: CallKind) => [...list].reverse().find((c) => c.kind === kind);
  const lastOk = (kind: CallKind) => [...list].reverse().find((c) => c.kind === kind && c.ok);
  return {
    calls: list,
    byEngine,
    active: { stt: lastOk('stt')?.engine ?? null, tts: lastOk('tts')?.engine ?? null },
    degraded: { stt: last('stt') ? !last('stt')!.ok : false, tts: last('tts') ? !last('tts')!.ok : false },
  };
}

/** Record one call. Keeps the newest 20. */
export function recordVoiceCall(call: Omit<HealthCall, 't'> & { t?: number }): void {
  calls = [...calls, { ...call, t: call.t ?? Date.now() }].slice(-HEALTH_SIZE);
  snapshot = compute(calls);
  for (const l of [...listeners]) l();
}

/** The current record. The same object is returned until the next call is recorded (safe for useSyncExternalStore). */
export function getVoiceHealth(): HealthSnapshot {
  return snapshot;
}

/** Subscribe to changes; returns the unsubscribe function. */
export function subscribeVoiceHealth(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test helper and "Reset demo" hook. */
export function resetVoiceHealth(): void {
  calls = [];
  snapshot = compute(calls);
  for (const l of [...listeners]) l();
}
