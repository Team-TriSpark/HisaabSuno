/**
 * Daily spending cap for the paid voice engine (Sarvam). The live link is public, so without a cap anyone could use
 * up the team's credit by talking to it. Each server process keeps a count per India calendar day; when the day's
 * allowance is used, Sarvam is skipped and the client falls back to the browser's free engines (and the typed box).
 *
 * Sarvam bills speech-to-text per second of audio (Saaras: Rs 30 per hour, so Rs 0.5 a minute) and text-to-speech per
 * character (Bulbul v4 Flash: Rs 20 per 10,000). Source and date: docs/SARVAM_FACTS.md.
 *
 *   SARVAM_STT_SECONDS_PER_DAY  default 1800 (30 minutes, about Rs 15 a day). 0 turns Sarvam STT off.
 *   SARVAM_TTS_CHARS_PER_DAY    default 10000 (about Rs 20 a day). 0 turns Sarvam TTS off.
 *
 * The count lives in memory: a restart starts the day again. That is a cap against runaway use, not billing.
 */
export const DEFAULT_STT_SECONDS_PER_DAY = 1800;
export const DEFAULT_TTS_CHARS_PER_DAY = 10000;

type Kind = 'stt' | 'tts';

interface Day {
  day: string;
  used: Record<Kind, number>;
}

const g = globalThis as unknown as { __hisaabBudget?: Day; __hisaabSarvamOutUntil?: number };

/**
 * Sarvam said "No credits available" (HTTP 402). Every further call would fail the same way, and each failed
 * listening call costs the bookkeeper a repeat (her clip went to Sarvam, the browser has to hear her again). So Sarvam
 * is switched off for a while: reserve() refuses it and /api/voice leaves it out, so the client goes straight to the
 * browser's free engines. Retried after OUT_OF_CREDIT_MS in case the credit was topped up.
 */
export const OUT_OF_CREDIT_MS = 10 * 60 * 1000;
export function markSarvamOutOfCredit(now = Date.now()): void {
  g.__hisaabSarvamOutUntil = now + OUT_OF_CREDIT_MS;
}
export function sarvamOutOfCredit(now = Date.now()): boolean {
  return (g.__hisaabSarvamOutUntil ?? 0) > now;
}

/** The India calendar day (IST, UTC+5:30) for a time, as YYYY-MM-DD. */
export function istDay(now: number): string {
  return new Date(now + 330 * 60 * 1000).toISOString().slice(0, 10);
}

function limitOf(kind: Kind, env: Record<string, string | undefined>): number {
  const raw = kind === 'stt' ? env.SARVAM_STT_SECONDS_PER_DAY : env.SARVAM_TTS_CHARS_PER_DAY;
  const n = raw === undefined || raw.trim() === '' ? NaN : Number(raw);
  if (Number.isFinite(n) && n >= 0) return Math.floor(n);
  return kind === 'stt' ? DEFAULT_STT_SECONDS_PER_DAY : DEFAULT_TTS_CHARS_PER_DAY;
}

function today(now: number): Day {
  const day = istDay(now);
  if (!g.__hisaabBudget || g.__hisaabBudget.day !== day) g.__hisaabBudget = { day, used: { stt: 0, tts: 0 } };
  return g.__hisaabBudget;
}

/**
 * Reserve `amount` (seconds or characters) before a paid call. Returns a refund function to call if the call fails
 * (Sarvam does not bill a failed call), or null when the day's allowance would be exceeded.
 */
export function reserve(kind: Kind, amount: number, env: Record<string, string | undefined> = process.env, now = Date.now()): (() => void) | null {
  if (sarvamOutOfCredit(now)) return null;
  const d = today(now);
  const want = Math.max(1, Math.ceil(amount));
  if (d.used[kind] + want > limitOf(kind, env)) return null;
  d.used[kind] += want;
  let refunded = false;
  return () => {
    if (refunded || g.__hisaabBudget !== d) return;
    refunded = true;
    d.used[kind] = Math.max(0, d.used[kind] - want);
  };
}

/** What is left today, for /api/voice. */
export function budgetLeft(env: Record<string, string | undefined> = process.env, now = Date.now()) {
  const d = today(now);
  return {
    sttSeconds: Math.max(0, limitOf('stt', env) - d.used.stt),
    ttsChars: Math.max(0, limitOf('tts', env) - d.used.tts),
  };
}

/** Test helper: forget today's count. */
export function resetBudget(): void {
  g.__hisaabBudget = undefined;
  g.__hisaabSarvamOutUntil = undefined;
}

/**
 * Seconds of audio in a clip, for the STT reservation. A WAV's length comes from its header; anything else (WebM/Opus
 * from MediaRecorder) is estimated from its size at about 16 kbit/s, which over-counts a little rather than under.
 */
export async function clipSeconds(file: Blob): Promise<number> {
  const head = new Uint8Array(await file.slice(0, 44).arrayBuffer());
  const ascii = (a: number, b: number) => String.fromCharCode(...head.slice(a, b));
  if (head.length >= 44 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE') {
    const v = new DataView(head.buffer);
    const byteRate = v.getUint32(28, true);
    if (byteRate > 0) return Math.max(0, file.size - 44) / byteRate;
  }
  return file.size / 2000;
}
