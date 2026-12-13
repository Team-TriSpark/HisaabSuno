/** Sarvam key pool and the voice spend that survives a restart. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SarvamError, sarvamErrorFrom, sarvamTranscribe } from '@/lib/sarvam';
import { REST_MS, allKeysOutOfCredit, keyPoolInfo, liveKeys, sarvamKeys, withSarvamKey } from '@/lib/voice/key-pool';

const env = { SARVAM_API_KEYS: 'aaa, bbb\nccc', SARVAM_API_KEY: 'bbb' };

describe('sarvam key pool', () => {
  it('reads SARVAM_API_KEYS and SARVAM_API_KEY, in order, without duplicates', () => {
    expect(sarvamKeys(env)).toEqual(['aaa', 'bbb', 'ccc']);
    expect(sarvamKeys({ SARVAM_API_KEY: ' one ' })).toEqual(['one']);
    expect(sarvamKeys({})).toEqual([]);
  });

  it('uses the first key while it works', async () => {
    const used: string[] = [];
    for (let i = 0; i < 3; i++) await withSarvamKey(async (k) => (used.push(k), 'ok'), env);
    expect(used).toEqual(['aaa', 'aaa', 'aaa']);
  });

  it('a key out of credit (402) rests and the same request goes to the next key', async () => {
    const used: string[] = [];
    const r = await withSarvamKey(async (k) => {
      used.push(k);
      if (k === 'aaa') throw new SarvamError(402, 'no credit');
      return k;
    }, env);
    expect(r).toBe('bbb');
    expect(used).toEqual(['aaa', 'bbb']);
    expect(liveKeys(env)).toEqual(['bbb', 'ccc']);
    // the next call starts at bbb: aaa is not asked again
    used.length = 0;
    await withSarvamKey(async (k) => (used.push(k), k), env);
    expect(used).toEqual(['bbb']);
  });

  it('401, 403 and 429 also move to the next key; a 429 rests only briefly', async () => {
    let t = 1_000_000;
    const now = () => t;
    await withSarvamKey(async (k) => {
      if (k === 'aaa') throw new SarvamError(429, 'slow down');
      return k;
    }, env, now);
    expect(liveKeys(env, t)).toEqual(['bbb', 'ccc']);
    t += REST_MS[429] + 1;
    expect(liveKeys(env, t)).toEqual(['aaa', 'bbb', 'ccc']);
  });

  it('a timeout or 5xx is NOT sent to another key (it may already be billed)', async () => {
    const used: string[] = [];
    await expect(
      withSarvamKey(async (k) => {
        used.push(k);
        throw new SarvamError(500, 'upstream');
      }, env),
    ).rejects.toMatchObject({ status: 500 });
    expect(used).toEqual(['aaa']);
  });

  it('every key out of credit: a 402, and the pool says so', async () => {
    await expect(withSarvamKey(async () => {
      throw new SarvamError(402, 'no credit');
    }, env)).rejects.toMatchObject({ status: 402 });
    expect(allKeysOutOfCredit(env)).toBe(true);
    expect(keyPoolInfo(env)).toEqual({ keys: 3, live: 0 });
    let called = false;
    await expect(withSarvamKey(async () => ((called = true), 'x'), env)).rejects.toMatchObject({ status: 402 });
    expect(called).toBe(false); // no request at all once every key is out
  });

  it('every key resting on a rate limit: 429, not 402 (would switch Sarvam off for 10 minutes)', async () => {
    await expect(withSarvamKey(async () => {
      throw new SarvamError(429, 'slow down');
    }, env)).rejects.toMatchObject({ status: 429 });
    await expect(withSarvamKey(async () => 'x', env)).rejects.toMatchObject({ status: 429 });
    expect(allKeysOutOfCredit(env)).toBe(false);
  });

  it('a 429 or 403 whose body names quota or credit counts as out of credit (402)', async () => {
    const res = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
    expect((await sarvamErrorFrom(res(429, { error: { code: 'insufficient_quota_error', message: 'Quota exceeded' } }), 'x')).status).toBe(402);
    expect((await sarvamErrorFrom(res(403, { error: { message: 'No credits available' } }), 'x')).status).toBe(402);
    expect((await sarvamErrorFrom(res(429, { error: { code: 'rate_limit_exceeded_error' } }), 'x')).status).toBe(429);
    expect((await sarvamErrorFrom(res(403, { error: { code: 'invalid_api_key_error' } }), 'x')).status).toBe(403);
    expect((await sarvamErrorFrom(new Response('oops', { status: 402 }), 'x')).status).toBe(402);
    // end to end: key aaa is used up, the same clip goes to bbb, aaa rests for hours
    const used: string[] = [];
    const f = (async (_u: string, init: RequestInit) => {
      const k = (init.headers as Record<string, string>)['api-subscription-key'];
      used.push(k);
      return k === 'aaa' ? res(429, { error: { code: 'insufficient_quota_error' } }) : res(200, { transcript: 'ok' });
    }) as unknown as typeof fetch;
    const t = await withSarvamKey((k) => sarvamTranscribe(new Blob(['a'], { type: 'audio/wav' }), 'hi-IN', k, f), env);
    expect(t).toBe('ok');
    expect(used).toEqual(['aaa', 'bbb']);
    expect(liveKeys(env, Date.now() + REST_MS[429] + 1)).toEqual(['bbb', 'ccc']);
  });

  it('no key set: 503, never a request', async () => {
    await expect(withSarvamKey(async () => 'x', {})).rejects.toMatchObject({ status: 503 });
  });
});

describe('voice spend survives a restart (database)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-voice-'));
  afterEach(() => {
    delete process.env.HISAAB_VOICE_PERSIST;
  });

  it('the daily cap and the spoken-audio cache come back after the memory is wiped', async () => {
    process.env.DATABASE_PATH = path.join(dir, 'v.db');
    process.env.HISAAB_VOICE_PERSIST = '1';
    const budget = await import('@/lib/voice/budget');
    const persist = await import('@/lib/voice/persist');
    persist.attachVoicePersistence();
    const now = Date.UTC(2026, 11, 13, 6);
    expect(budget.reserve('tts', 1000, {}, now)).not.toBeNull();
    await new Promise((r) => setTimeout(r, budget.SAVE_DELAY_MS + 200));
    // a restart: the in-memory count is gone, the database still has it
    budget.resetBudget();
    expect(budget.budgetLeft({}, now).ttsChars).toBe(budget.DEFAULT_TTS_CHARS_PER_DAY - 1000);

    persist.rememberSpeech('hi-IN|bulbul:v3|roopa|नमस्ते', 'QUJD', 'bulbul:v3');
    expect(persist.cachedSpeech('hi-IN|bulbul:v3|roopa|नमस्ते')).toEqual({ audio: 'QUJD', model: 'bulbul:v3' });
    expect(persist.cachedSpeech('hi-IN|bulbul:v3|roopa|other')).toBeNull();
    budget.setBudgetStore(null);
  }, 15000);
});
