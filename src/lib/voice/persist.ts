/**
 * Voice spending that survives a restart (server only): the day's Sarvam usage and the spoken audio for each
 * sentence. Both live in the real-groups store (Turso when configured), so Render's sleep/wake cycle neither resets the
 * daily cap nor makes us pay again for a sentence already spoken. Every call is wrapped: a database problem never
 * stops a voice request, it only means that request is not remembered.
 */
import { getRealDb } from '../db';
import { setBudgetStore } from './budget';

const g = globalThis as unknown as { __hisaabVoicePersist?: boolean };

/** Rows kept in the audio cache; the oldest go first. About 30 KB each, so a few tens of MB at most. */
export const TTS_CACHE_ROWS = 1500;

/** Off inside the test runner unless a test asks for it, so tests never write into a real store. */
function enabled(): boolean {
  return !process.env.VITEST || process.env.HISAAB_VOICE_PERSIST === '1';
}

function db() {
  if (!enabled()) throw new Error('voice persistence off in tests');
  const d = getRealDb();
  if (!g.__hisaabVoicePersist) {
    d.exec(`CREATE TABLE IF NOT EXISTS voice_spend (day TEXT PRIMARY KEY, stt INTEGER NOT NULL DEFAULT 0, tts INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS tts_cache (k TEXT PRIMARY KEY, audio TEXT NOT NULL, model TEXT NOT NULL, at INTEGER NOT NULL);`);
    g.__hisaabVoicePersist = true;
  }
  return d;
}

/** Call once per request handler; cheap after the first time. Attaches the database to the daily cap. */
export function attachVoicePersistence(): void {
  if (!enabled()) return;
  try {
    db();
    setBudgetStoreOnce();
  } catch (e) {
    console.error('voice persistence unavailable:', (e as Error).message);
  }
}

let attached = false;
function setBudgetStoreOnce(): void {
  if (attached) return;
  attached = true;
  setBudgetStore({
    load(day) {
      const r = db().prepare('SELECT stt, tts FROM voice_spend WHERE day = ?').get(day) as { stt: number; tts: number } | undefined;
      return r ?? null;
    },
    save(day, used) {
      // MAX keeps the higher count if two server processes wrote the same day
      db()
        .prepare(
          'INSERT INTO voice_spend (day, stt, tts) VALUES (?, ?, ?) ON CONFLICT(day) DO UPDATE SET stt = MAX(stt, excluded.stt), tts = MAX(tts, excluded.tts)',
        )
        .run(day, used.stt, used.tts);
    },
  });
}

export function cachedSpeech(k: string): { audio: string; model: string } | null {
  try {
    const r = db().prepare('SELECT audio, model FROM tts_cache WHERE k = ?').get(k) as { audio: string; model: string } | undefined;
    return r ?? null;
  } catch {
    return null;
  }
}

export function rememberSpeech(k: string, audio: string, model: string, now = Date.now()): void {
  if (!enabled()) return;
  try {
    const d = db();
    d.prepare('INSERT OR REPLACE INTO tts_cache (k, audio, model, at) VALUES (?, ?, ?, ?)').run(k, audio, model, now);
    d.prepare('DELETE FROM tts_cache WHERE k IN (SELECT k FROM tts_cache ORDER BY at DESC LIMIT -1 OFFSET ?)').run(TTS_CACHE_ROWS);
  } catch (e) {
    console.error('speech not cached:', (e as Error).message);
  }
}
