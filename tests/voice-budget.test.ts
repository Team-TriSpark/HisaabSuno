/** Daily Sarvam cap: the public link cannot burn the team's credit; over the cap, the chain falls back for free. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { budgetLeft, clipSeconds, istDay, reserve, resetBudget } from '@/lib/voice/budget';
import { SttChainError, runStt } from '@/lib/voice/stt-chain';

function wav(seconds: number, rate = 16000): Blob {
  const data = Math.round(seconds * rate * 2);
  const b = new ArrayBuffer(44 + data);
  const v = new DataView(b);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + data, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, data, true);
  return new Blob([b], { type: 'audio/wav' });
}

const ok = (async () => Response.json({ transcript: 'सौ बचत' })) as unknown as typeof fetch;
const fail = (async () => new Response('x', { status: 500 })) as unknown as typeof fetch;
const NOW = Date.parse('2026-12-13T05:00:00Z');

beforeEach(() => resetBudget());
afterEach(() => resetBudget());

describe('budget', () => {
  it('reserves until the limit, then refuses', () => {
    const env = { SARVAM_STT_SECONDS_PER_DAY: '10' };
    expect(reserve('stt', 4, env, NOW)).not.toBeNull();
    expect(reserve('stt', 5.2, env, NOW)).not.toBeNull(); // rounds up to 6: 10 used
    expect(reserve('stt', 1, env, NOW)).toBeNull();
    expect(budgetLeft(env, NOW).sttSeconds).toBe(0);
  });
  it('a refund gives the amount back once', () => {
    const env = { SARVAM_TTS_CHARS_PER_DAY: '100' };
    const r = reserve('tts', 80, env, NOW)!;
    expect(reserve('tts', 30, env, NOW)).toBeNull();
    r();
    r();
    expect(budgetLeft(env, NOW).ttsChars).toBe(100);
  });
  it('a new India day starts fresh (midnight IST, not UTC)', () => {
    const env = { SARVAM_STT_SECONDS_PER_DAY: '5' };
    const before = Date.parse('2026-12-13T18:29:00Z'); // 23:59 IST
    expect(reserve('stt', 5, env, before)).not.toBeNull();
    expect(reserve('stt', 1, env, before)).toBeNull();
    expect(istDay(before)).toBe('2026-12-13');
    const after = Date.parse('2026-12-13T18:31:00Z'); // 00:01 IST next day
    expect(istDay(after)).toBe('2026-12-14');
    expect(reserve('stt', 1, env, after)).not.toBeNull();
  });
  it('0 turns the engine off; junk falls back to the default', () => {
    expect(reserve('stt', 1, { SARVAM_STT_SECONDS_PER_DAY: '0' }, NOW)).toBeNull();
    expect(budgetLeft({ SARVAM_STT_SECONDS_PER_DAY: 'lots' }, NOW).sttSeconds).toBe(1800);
    expect(budgetLeft({}, NOW).ttsChars).toBe(10000);
  });
  it('clip length comes from the WAV header, else from the size', async () => {
    expect(await clipSeconds(wav(4))).toBeCloseTo(4, 3);
    expect(await clipSeconds(wav(2, 48000))).toBeCloseTo(2, 3);
    expect(await clipSeconds(new Blob([new Uint8Array(8000)], { type: 'audio/webm' }))).toBe(4);
  });
});

describe('the STT chain respects the cap', () => {
  const env = { SARVAM_API_KEY: 'k', SARVAM_STT_SECONDS_PER_DAY: '6', STT_ORDER: 'sarvam' };
  it('calls Sarvam while there is budget, then skips it with a 429 (the client falls back to the browser)', async () => {
    const a = await runStt({ file: wav(4), lang: 'hi-IN', env, fetchImpl: ok });
    expect(a.transcript).toBe('सौ बचत');
    let calls = 0;
    const counting = (async () => (calls++, Response.json({ transcript: 'x' }))) as unknown as typeof fetch;
    const err = await runStt({ file: wav(4), lang: 'hi-IN', env, fetchImpl: counting }).catch((e) => e);
    expect(err).toBeInstanceOf(SttChainError);
    expect(err.status).toBe(429);
    expect(err.tried).toEqual([{ engine: 'sarvam', ok: false, ms: 0, status: 429, error: 'budget' }]);
    expect(calls).toBe(0);
  });
  it('a failed call is not counted', async () => {
    await runStt({ file: wav(4), lang: 'hi-IN', env, fetchImpl: fail }).catch(() => null);
    await runStt({ file: wav(4), lang: 'hi-IN', env, fetchImpl: fail }).catch(() => null);
    expect(budgetLeft(env).sttSeconds).toBe(6);
  });
  it('Wispr is not limited by the Sarvam cap', async () => {
    const both = { ...env, WISPR_API_KEY: 'w', STT_ORDER: 'sarvam,wispr', SARVAM_STT_SECONDS_PER_DAY: '0' };
    const wisprOk = (async () => Response.json({ text: 'सौ बचत' })) as unknown as typeof fetch;
    const out = await runStt({ file: wav(3), lang: 'hi-IN', env: both, fetchImpl: wisprOk });
    expect(out.engine).toBe('wispr');
    expect(out.tried[0]).toMatchObject({ engine: 'sarvam', error: 'budget' });
  });
});

describe('/api/tts respects the cap', () => {
  it('429 once the day\'s characters are used', async () => {
    process.env.SARVAM_API_KEY = 'k';
    process.env.SARVAM_TTS_CHARS_PER_DAY = '0';
    try {
      const { POST } = await import('@/app/api/tts/route');
      const r = await POST(new Request('http://t/api/tts', { method: 'POST', body: JSON.stringify({ text: 'नमस्ते', lang: 'hi-IN' }) }));
      expect(r.status).toBe(429);
      expect(await r.json()).toEqual({ error: 'daily voice budget used' });
    } finally {
      delete process.env.SARVAM_API_KEY;
      delete process.env.SARVAM_TTS_CHARS_PER_DAY;
    }
  });
});

describe('/api/tts cache', () => {
  it('the same text and language is fetched once; the repeat is free and instant', async () => {
    const { vi } = await import('vitest');
    process.env.SARVAM_API_KEY = 'k';
    let calls = 0;
    vi.stubGlobal('fetch', async () => (calls++, Response.json({ audios: ['QUJD'] })));
    try {
      const { POST } = await import('@/app/api/tts/route');
      const req = () => new Request('http://t/api/tts', { method: 'POST', body: JSON.stringify({ text: 'कैश की जाँच ' + 'अ', lang: 'hi-IN' }) });
      const a = await (await POST(req())).json();
      const b = await (await POST(req())).json();
      expect(a.audio).toBe('QUJD');
      expect(b).toMatchObject({ audio: 'QUJD', cached: true, ms: 0 });
      expect(calls).toBe(1);
      expect(budgetLeft().ttsChars).toBe(10000 - 'कैश की जाँच अ'.length);
    } finally {
      vi.unstubAllGlobals();
      delete process.env.SARVAM_API_KEY;
    }
  });
});

describe('out of Sarvam credit', () => {
  it('refuses Sarvam for a while after a 402, then tries again', async () => {
    const { markSarvamOutOfCredit, sarvamOutOfCredit, reserve, resetBudget, OUT_OF_CREDIT_MS } = await import('@/lib/voice/budget');
    resetBudget();
    const t = Date.UTC(2026, 11, 13, 6);
    expect(reserve('tts', 10, {}, t)).not.toBeNull();
    markSarvamOutOfCredit(t);
    expect(sarvamOutOfCredit(t + 1000)).toBe(true);
    expect(reserve('stt', 3, {}, t + 1000)).toBeNull();
    expect(sarvamOutOfCredit(t + OUT_OF_CREDIT_MS + 1)).toBe(false);
    expect(reserve('stt', 3, {}, t + OUT_OF_CREDIT_MS + 1)).not.toBeNull();
    resetBudget();
  });
});
