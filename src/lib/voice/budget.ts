/**
 * Daily spending cap for the paid voice engine (Sarvam). The live link is public, so without a cap anyone could use
 * up the team's credit by talking to it. Each server process keeps a count per India calendar day; when the day's
 * allowance is used, Sarvam is skipped and the client falls back to the browser's free engines (and the typed box).
 *
 * Sarvam bills speech-to-text per second of audio (Saaras: Rs 30 per hour, so Rs 0.5 a minute) and text-to-speech per
 * character (Bulbul v4 Flash: Rs 20 per 10,000). Source and date: docs/SARVAM_FACTS.md.
 *
 *   SARVAM_STT_SECONDS_PER_DAY  default 900 (15 minutes, about Rs 7.50 a day). 0 turns Sarvam STT off.
 *   SARVAM_TTS_CHARS_PER_DAY    default 4000 (about Rs 12 a day with Bulbul v3). 0 turns Sarvam TTS off.
 *
 * The count is kept in memory AND in the database (setBudgetStore, voice/persist.ts), so a restart does not start the
 * day again. Before 13 Dec it was memory only: Render's free tier sleeps and wakes several times a day, every wake
 * reset the cap, and the first Rs 100 of credit went in a few days. Saves are batched (every few seconds) so a paid
 * call never waits on the database.
 */
export const DEFAULT_STT_SECONDS_PER_DAY = 900;
export const DEFAULT_TTS_CHARS_PER_DAY = 4000;


type Kind = 'stt' | 'tts';

interface Day {
  day: string;
  used: Record<Kind, number>;
}

const g = globalThis as unknown as { __hisaabBudget?: Day; __hisaabSarvamOutUntil?: number };

/** Where the day's count survives a restart. Both calls must be cheap and must never throw into a voice request. */
export interface BudgetStore {
  load(day: string): { stt: number; tts: number } | null;
  save(day: string, used: { stt: number; tts: number }): void;
}
let store: BudgetStore | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
export const SAVE_DELAY_MS = 3000;

export function setBudgetStore(s: BudgetStore | null): void {
  store = s;
  g.__hisaabBudget = undefined; // reload from the store on next use
}

function scheduleSave(): void {
  if (!store || saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const d = g.__hisaabBudget;
    if (!d || !store) return;
    try {
      store.save(d.day, { ...d.used });
    } catch (e) {
      console.error('voice budget not saved:', (e as Error).message);
    }
  }, SAVE_DELAY_MS);
  (saveTimer as { unref?: () => void }).unref?.();
}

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
  if (!g.__hisaabBudget || g.__hisaabBudget.day !== day) {
    let used = { stt: 0, tts: 0 };
    try {
      const saved = store?.load(day);
      if (saved) used = { stt: Math.max(0, saved.stt | 0), tts: Math.max(0, saved.tts | 0) };
    } catch (e) {
      console.error('voice budget not loaded:', (e as Error).message);
    }
    g.__hisaabBudget = { day, used };
  }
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
  scheduleSave();
  let refunded = false;
  return () => {
    if (refunded || g.__hisaabBudget !== d) return;
    refunded = true;
    d.used[kind] = Math.max(0, d.used[kind] - want);
    scheduleSave();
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
