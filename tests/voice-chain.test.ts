import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSttOrder, parseTtsOrder, voiceInfo } from '@/lib/voice/order';
import { encodeWav, isWav, normalizeWav16k, parseWav, resample, toBase64, toMono, wavSeconds } from '@/lib/voice/wav';
import { WISPR_URL, WISPR_WARMUP_URL, WisprError, wisprWarmup, buildWisprRequest, wisprLanguage, wisprTranscribe } from '@/lib/voice/wispr';
import { buildSttRequest, buildTtsRequest, cleanKeyterms, sarvamSpeakDetailed, ttsPlan } from '@/lib/sarvam';
import { SttChainError, runStt, serverSttEngines } from '@/lib/voice/stt-chain';
import { HEALTH_SIZE, getVoiceHealth, recordVoiceCall, resetVoiceHealth, subscribeVoiceHealth, summarize } from '@/lib/voice/health';
import { ChainInput, ChainOutput } from '@/lib/voice/engine';
import { VoiceError, type ListenOptions, type SpeechInput, type SpeechOutput } from '@/lib/voice/types';

// ---- helpers -----------------------------------------------------------------------------------------------------

function sine(seconds: number, rate: number, channels = 1): Int16Array {
  const n = Math.round(seconds * rate);
  const out = new Int16Array(n * channels);
  for (let i = 0; i < n; i++) for (let c = 0; c < channels; c++) out[i * channels + c] = Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 8000);
  return out;
}

/** a PCM16 WAV with any sample rate and channel count */
function wavBytes(seconds: number, rate: number, channels = 1): Uint8Array {
  const mono = encodeWav(sine(seconds, rate, channels), rate);
  if (channels === 1) return mono;
  // patch the header: encodeWav writes mono; make it say `channels`
  const v = new DataView(mono.buffer);
  v.setUint16(22, channels, true);
  v.setUint32(28, rate * 2 * channels, true);
  v.setUint16(32, 2 * channels, true);
  return mono;
}

const blob = (bytes: Uint8Array, type = 'audio/wav') => new Blob([bytes as BlobPart], { type });
const webm = () => new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3])], { type: 'audio/webm' });

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>;
function fakeFetch(handler: Handler): typeof fetch & { calls: Array<{ url: string; init: RequestInit }> } {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return handler(String(url), init);
  }) as typeof fetch & { calls: typeof calls };
  f.calls = calls;
  return f;
}
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status });
const isWispr = (u: string) => u.includes('wisprflow.ai');

const BOTH = { WISPR_API_KEY: 'wk-secret', SARVAM_API_KEY: 'sk-secret' };

// ---- order -------------------------------------------------------------------------------------------------------

describe('STT_ORDER', () => {
  it('default is wispr, sarvam, browser', () => expect(parseSttOrder(undefined)).toEqual(['wispr', 'sarvam', 'browser']));
  it('empty or junk falls back to the default', () => {
    expect(parseSttOrder('')).toEqual(['wispr', 'sarvam', 'browser']);
    expect(parseSttOrder('foo,bar')).toEqual(['wispr', 'sarvam', 'browser']);
  });
  it('is case and space tolerant', () => expect(parseSttOrder(' Sarvam , WISPR,browser ')).toEqual(['sarvam', 'wispr', 'browser']));
  it('drops repeats', () => expect(parseSttOrder('sarvam,sarvam,browser')).toEqual(['sarvam', 'browser']));
  it('browser is always kept, last if the owner left it out', () => expect(parseSttOrder('sarvam')).toEqual(['sarvam', 'browser']));
  it('browser can come first', () => expect(parseSttOrder('browser,sarvam')).toEqual(['browser', 'sarvam']));
  it('tts default is browser then sarvam', () => {
    expect(parseTtsOrder(undefined)).toEqual(['sarvam', 'browser']);
    expect(parseTtsOrder('sarvam')).toEqual(['sarvam']);
  });
  it('voiceInfo lists only engines that have a key, and never a key', () => {
    expect(voiceInfo({})).toMatchObject({ engine: 'browser', sttOrder: ['browser'], ttsOrder: ['browser'], sarvamKeySet: false, wisprKeySet: false });
    expect(voiceInfo({ SARVAM_API_KEY: 'x' })).toMatchObject({ engine: 'sarvam', sttOrder: ['sarvam', 'browser'], ttsOrder: ['sarvam', 'browser'] });
    const both = voiceInfo(BOTH);
    expect(both).toMatchObject({ engine: 'wispr', sttOrder: ['wispr', 'sarvam', 'browser'] });
    expect(JSON.stringify(both)).not.toContain('secret');
    expect(voiceInfo({ ...BOTH, STT_ORDER: 'sarvam,wispr,browser' }).engine).toBe('sarvam');
    expect(voiceInfo({ WISPR_API_KEY: ' ', SARVAM_API_KEY: '' }).sttOrder).toEqual(['browser']);
  });
});

// ---- wav ---------------------------------------------------------------------------------------------------------

describe('wav helpers', () => {
  it('encode then parse round-trips', () => {
    const src = sine(0.25, 16000);
    const bytes = encodeWav(src, 16000);
    expect(isWav(bytes)).toBe(true);
    const w = parseWav(bytes)!;
    expect(w.sampleRate).toBe(16000);
    expect(w.channels).toBe(1);
    expect(Array.from(w.samples)).toEqual(Array.from(src));
    expect(wavSeconds(w)).toBeCloseTo(0.25, 3);
  });
  it('float samples are clamped and scaled', () => {
    const w = parseWav(encodeWav(Float32Array.from([0, 1, -1, 2, -2, 0.5]), 16000))!;
    expect(Array.from(w.samples)).toEqual([0, 32767, -32768, 32767, -32768, 16384]);
  });
  it('is not a wav: webm, empty, short, wrong codec', () => {
    expect(isWav(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))).toBe(false);
    expect(parseWav(new Uint8Array(0))).toBeNull();
    const bad = encodeWav(sine(0.1, 16000), 16000);
    new DataView(bad.buffer).setUint16(20, 3, true); // float format
    expect(parseWav(bad)).toBeNull();
    const bits = encodeWav(sine(0.1, 16000), 16000);
    new DataView(bits.buffer).setUint16(34, 8, true);
    expect(parseWav(bits)).toBeNull();
  });
  it('a truncated data chunk still parses what is there', () => {
    const bytes = encodeWav(sine(0.5, 16000), 16000);
    const cut = bytes.subarray(0, bytes.length - 1001);
    const w = parseWav(cut)!;
    expect(w.samples.length).toBeGreaterThan(7000);
  });
  it('resample 44.1 kHz to 16 kHz keeps the duration', () => {
    const out = resample(sine(1, 44100), 44100, 16000);
    expect(Math.abs(out.length - 16000)).toBeLessThanOrEqual(1);
  });
  it('resample to the same rate is a copy', () => {
    const src = Int16Array.from([0, 16384, -16384]);
    expect(Array.from(resample(src, 16000, 16000))).toEqual([0, 0.5, -0.5]);
  });
  it('toMono averages channels', () => {
    expect(Array.from(toMono(Int16Array.from([100, 200, -50, 50]), 2))).toEqual([150, 0]);
  });
  it('normalizeWav16k leaves a good file alone', () => {
    const b = wavBytes(0.2, 16000);
    expect(normalizeWav16k(b)).toBe(b);
  });
  it('normalizeWav16k converts 44.1 kHz to 16 kHz', () => {
    const out = normalizeWav16k(wavBytes(1, 44100))!;
    const w = parseWav(out)!;
    expect(w.sampleRate).toBe(16000);
    expect(w.channels).toBe(1);
    expect(Math.abs(w.samples.length - 16000)).toBeLessThanOrEqual(1);
  });
  it('normalizeWav16k folds stereo to mono', () => {
    const out = normalizeWav16k(wavBytes(0.5, 16000, 2))!;
    expect(parseWav(out)!.channels).toBe(1);
  });
  it('normalizeWav16k returns null for webm', () => {
    expect(normalizeWav16k(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
  });
  it('toBase64', () => expect(toBase64(new TextEncoder().encode('hisaab'))).toBe('aGlzYWFi'));
});

// ---- wispr -------------------------------------------------------------------------------------------------------

describe('Wispr request (docs/WISPR_FACTS.md)', () => {
  it('language: ISO 639-1 from a BCP-47 tag', () => {
    expect(wisprLanguage('hi-IN')).toBe('hi');
    expect(wisprLanguage('kn_IN')).toBe('kn');
    expect(wisprLanguage('en')).toBe('en');
    expect(wisprLanguage('???')).toBe('hi');
  });
  it('builds the REST request', () => {
    const wav = wavBytes(0.1, 16000);
    const { url, init } = buildWisprRequest(wav, 'mr-IN', 'KEY123', ['सुनीता', 'बचत']);
    expect(url).toBe('https://platform-api.wisprflow.ai/api/v1/dash/api');
    expect(url).toBe(WISPR_URL);
    expect(init.method).toBe('POST');
    const h = init.headers as Record<string, string>;
    expect(h.Authorization).toBe('Bearer KEY123');
    expect(h['Content-Type']).toBe('application/json');
    const body = JSON.parse(init.body as string);
    expect(body.language).toEqual(['mr']);
    expect(body.context.dictionary_context).toEqual(['सुनीता', 'बचत']);
    expect(body.context.app.type).toBe('other');
    // the audio is the WAV, base64
    const raw = Buffer.from(body.audio, 'base64');
    expect(raw.subarray(0, 4).toString()).toBe('RIFF');
  });
  it('the key is only in the header, never in the body', () => {
    const { init } = buildWisprRequest(wavBytes(0.1, 16000), 'hi-IN', 'KEY123');
    expect(init.body as string).not.toContain('KEY123');
  });
  it('reads `text`', async () => {
    const f = fakeFetch(() => json({ text: '  सौ बचत  ', detected_language: 'hi' }));
    expect(await wisprTranscribe(blob(wavBytes(0.2, 16000)), 'hi-IN', 'K', { fetchImpl: f })).toBe('सौ बचत');
    expect(f.calls[0].url).toBe(WISPR_URL);
  });
  it('converts a 44.1 kHz wav before sending', async () => {
    const f = fakeFetch(() => json({ text: 'x' }));
    await wisprTranscribe(blob(wavBytes(0.5, 44100)), 'hi-IN', 'K', { fetchImpl: f });
    const sent = JSON.parse(f.calls[0].init.body as string).audio;
    expect(parseWav(new Uint8Array(Buffer.from(sent, 'base64')))!.sampleRate).toBe(16000);
  });
  it('webm is refused with 415 before any network call', async () => {
    const f = fakeFetch(() => json({ text: 'x' }));
    await expect(wisprTranscribe(webm(), 'hi-IN', 'K', { fetchImpl: f })).rejects.toMatchObject({ status: 415 });
    expect(f.calls.length).toBe(0);
  });
  it('http errors carry the status', async () => {
    const f = fakeFetch(() => json({ detail: 'x' }, 401));
    await expect(wisprTranscribe(blob(wavBytes(0.1, 16000)), 'hi-IN', 'K', { fetchImpl: f })).rejects.toBeInstanceOf(WisprError);
    await expect(wisprTranscribe(blob(wavBytes(0.1, 16000)), 'hi-IN', 'K', { fetchImpl: f })).rejects.toMatchObject({ status: 401 });
  });
  it('warm-up is a GET with the bearer key and never throws', async () => {
    const ok = fakeFetch(() => json({ status: 'warmed' }));
    expect(await wisprWarmup('K', ok)).toBe(true);
    expect(ok.calls[0].url).toBe(WISPR_WARMUP_URL);
    expect((ok.calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer K');
    expect(await wisprWarmup('K', fakeFetch(() => json({}, 401)))).toBe(false);
    expect(await wisprWarmup('K', (async () => Promise.reject(new Error('down'))) as typeof fetch)).toBe(false);
  });
  it('a missing text field is an empty transcript', async () => {
    const f = fakeFetch(() => json({}));
    expect(await wisprTranscribe(blob(wavBytes(0.1, 16000)), 'hi-IN', 'K', { fetchImpl: f })).toBe('');
  });
});

// ---- sarvam ------------------------------------------------------------------------------------------------------

describe('Sarvam request details (docs/SARVAM_FACTS.md)', () => {
  it('keyterms: trimmed, unique, at most 50 of 64 characters', () => {
    const many = Array.from({ length: 80 }, (_, i) => `name${i}`);
    expect(cleanKeyterms(many).length).toBe(50);
    expect(cleanKeyterms(['a', 'a', ' b ', ''])).toEqual(['a', 'b']);
    expect(cleanKeyterms(['x'.repeat(100)])[0].length).toBe(64);
    expect(cleanKeyterms(undefined)).toEqual([]);
  });
  it('STT sends keyterms only when there are hints', () => {
    const none = buildSttRequest(blob(wavBytes(0.1, 16000)), 'kn-IN', 'K').init.body as FormData;
    expect(none.get('keyterms')).toBeNull();
    const some = buildSttRequest(blob(wavBytes(0.1, 16000)), 'kn-IN', 'K', ['ಲಕ್ಷ್ಮಿ']).init.body as FormData;
    expect(JSON.parse(some.get('keyterms') as string)).toEqual(['ಲಕ್ಷ್ಮಿ']);
    expect(some.get('language_code')).toBe('kn-IN');
  });
  it('STT names the upload by its type', () => {
    const w = buildSttRequest(blob(wavBytes(0.1, 16000)), 'hi-IN', 'K').init.body as FormData;
    expect((w.get('file') as File).name).toBe('speech.wav');
    const b = buildSttRequest(webm(), 'hi-IN', 'K').init.body as FormData;
    expect((b.get('file') as File).name).toBe('speech.webm');
  });
  it('TTS plan: v4 Flash with a language speaker, then v3', () => {
    expect(ttsPlan('kn-IN', {})).toEqual([
      { model: 'bulbul:v4-flash', speaker: 'chaitra_kn_conversation' },
      { model: 'bulbul:v3', speaker: 'priya' },
    ]);
    expect(ttsPlan('hi-IN', {})).toEqual([{ model: 'bulbul:v4-flash', speaker: 'roopa_hi_conversational' }, { model: 'bulbul:v3', speaker: 'roopa' }]);
    expect(ttsPlan('hi-IN', { SARVAM_TTS_MODEL: 'bulbul:v3' })).toEqual([{ model: 'bulbul:v3', speaker: 'roopa' }]);
    expect(ttsPlan('hi-IN', { SARVAM_TTS_HI: 'roopa' })).toEqual([{ model: 'bulbul:v3', speaker: 'roopa' }]);
    expect(ttsPlan('hi-IN', { SARVAM_TTS_HI: 'roopa_hi_conversational' })[0]).toEqual({ model: 'bulbul:v4-flash', speaker: 'roopa_hi_conversational' });
    expect(ttsPlan('bn-IN', {})[0].speaker).toBe('roopa_bn_conversational');
    expect(ttsPlan('mr-IN', {})[0].speaker).toBe('ishita_mr_conversational');
    expect(ttsPlan('en-IN', {})[0].model).toBe('bulbul:v4-flash');
  });
  it('SARVAM_TTS_MODEL=bulbul:v3 skips v4 Flash; an unknown language goes straight to v3', () => {
    expect(ttsPlan('mr-IN', { SARVAM_TTS_MODEL: 'bulbul:v3' })).toEqual([{ model: 'bulbul:v3', speaker: 'priya' }]);
    expect(ttsPlan('ta-IN', {})).toEqual([{ model: 'bulbul:v3', speaker: 'priya' }]);
  });
  it('TTS request carries the chosen model and speaker', () => {
    const { init } = buildTtsRequest('x'.repeat(3000), 'hi-IN', 'K', { model: 'bulbul:v3', speaker: 'priya' });
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ model: 'bulbul:v3', speaker: 'priya', output_audio_codec: 'mp3', language_code: 'hi-IN' });
    expect(body.text.length).toBe(2500);
  });
  it('a refused speaker (400) falls back to v3', async () => {
    const f = fakeFetch((_u, init) => {
      const b = JSON.parse(init.body as string);
      return b.model === 'bulbul:v4-flash' ? json({ error: { message: 'bad speaker' } }, 400) : json({ audios: ['QUJD'] });
    });
    const r = await sarvamSpeakDetailed('नमस्ते', 'mr-IN', 'K', f, { env: {} });
    expect(r).toEqual({ audio: 'QUJD', model: 'bulbul:v3' });
    expect(f.calls.length).toBe(2);
  });
  it('v4 Flash works first time when the speaker is accepted', async () => {
    const f = fakeFetch(() => json({ audios: ['QUJD'] }));
    expect((await sarvamSpeakDetailed('x', 'mr-IN', 'K', f, { env: {} })).model).toBe('bulbul:v4-flash');
    expect(f.calls.length).toBe(1);
  });
  it('a rate limit (429) is not retried with another model', async () => {
    const f = fakeFetch(() => json({}, 429));
    await expect(sarvamSpeakDetailed('x', 'mr-IN', 'K', f, { env: {} })).rejects.toMatchObject({ status: 429 });
    expect(f.calls.length).toBe(1);
  });
  it('both models refused: the error is thrown', async () => {
    const f = fakeFetch(() => json({}, 422));
    await expect(sarvamSpeakDetailed('x', 'mr-IN', 'K', f, { env: {} })).rejects.toMatchObject({ status: 422 });
    expect(f.calls.length).toBe(2);
  });
});

// ---- the server chain --------------------------------------------------------------------------------------------

describe('runStt: Wispr -> Sarvam with timeouts and fallback', () => {
  const wav = () => blob(wavBytes(0.3, 16000));

  it('uses Wispr first when it answers', async () => {
    const f = fakeFetch((u) => (isWispr(u) ? json({ text: 'सौ बचत' }) : json({ transcript: 'unused' })));
    const r = await runStt({ file: wav(), lang: 'hi-IN', env: BOTH, fetchImpl: f });
    expect(r.engine).toBe('wispr');
    expect(r.transcript).toBe('सौ बचत');
    expect(r.tried).toHaveLength(1);
    expect(f.calls).toHaveLength(1);
  });
  it('falls to Sarvam when Wispr answers 500', async () => {
    const f = fakeFetch((u) => (isWispr(u) ? json({}, 500) : json({ transcript: 'सौ बचत' })));
    const r = await runStt({ file: wav(), lang: 'hi-IN', env: BOTH, fetchImpl: f });
    expect(r.engine).toBe('sarvam');
    expect(r.tried.map((a) => [a.engine, a.ok, a.status])).toEqual([
      ['wispr', false, 500],
      ['sarvam', true, undefined],
    ]);
  });
  it('falls to Sarvam when Wispr throws a network error', async () => {
    const f = fakeFetch((u) => {
      if (isWispr(u)) throw new TypeError('fetch failed');
      return json({ transcript: 'ok' });
    });
    const r = await runStt({ file: wav(), lang: 'hi-IN', env: BOTH, fetchImpl: f });
    expect(r.engine).toBe('sarvam');
    expect(r.tried[0]).toMatchObject({ engine: 'wispr', ok: false, error: 'network' });
  });
  it('a hung engine times out and the next one takes over', async () => {
    const f = fakeFetch((u, init) => {
      if (!isWispr(u)) return json({ transcript: 'तैयार' });
      return new Promise<Response>((_res, rej) => init.signal!.addEventListener('abort', () => rej(init.signal!.reason)));
    });
    const t0 = Date.now();
    const r = await runStt({ file: wav(), lang: 'hi-IN', env: BOTH, fetchImpl: f, timeoutMs: 40 });
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(r.engine).toBe('sarvam');
    expect(r.tried[0]).toMatchObject({ engine: 'wispr', ok: false, error: 'timeout' });
  });
  it('WebM audio skips Wispr (it needs WAV) without a network call', async () => {
    const f = fakeFetch((u) => (isWispr(u) ? json({ text: 'no' }) : json({ transcript: 'हाँ' })));
    const r = await runStt({ file: webm(), lang: 'hi-IN', env: BOTH, fetchImpl: f });
    expect(r.engine).toBe('sarvam');
    expect(r.tried[0]).toMatchObject({ engine: 'wispr', ok: false, error: 'unsupported', status: 415 });
    expect(f.calls.every((c) => !isWispr(c.url))).toBe(true);
  });
  it('only Sarvam keyed: Wispr is never called', async () => {
    const f = fakeFetch(() => json({ transcript: 'x' }));
    const r = await runStt({ file: wav(), lang: 'hi-IN', env: { SARVAM_API_KEY: 'k' }, fetchImpl: f });
    expect(r.engine).toBe('sarvam');
    expect(f.calls.every((c) => !isWispr(c.url))).toBe(true);
  });
  it('STT_ORDER=sarvam,wispr tries Sarvam first', async () => {
    const f = fakeFetch(() => json({ transcript: 'first', text: 'second' }));
    const r = await runStt({ file: wav(), lang: 'hi-IN', env: { ...BOTH, STT_ORDER: 'sarvam,wispr,browser' }, fetchImpl: f });
    expect(r.engine).toBe('sarvam');
  });
  it('`want` narrows the engines, it cannot add an unkeyed one', async () => {
    const f = fakeFetch(() => json({ transcript: 's', text: 'w' }));
    expect((await runStt({ file: wav(), lang: 'hi-IN', env: BOTH, fetchImpl: f, want: ['sarvam'] })).engine).toBe('sarvam');
    await expect(runStt({ file: wav(), lang: 'hi-IN', env: { SARVAM_API_KEY: 'k' }, fetchImpl: f, want: ['wispr'] })).rejects.toMatchObject({ status: 503 });
  });
  it('no keys: 503, no network', async () => {
    const f = fakeFetch(() => json({}));
    await expect(runStt({ file: wav(), lang: 'hi-IN', env: {}, fetchImpl: f })).rejects.toMatchObject({ status: 503 });
    expect(f.calls).toHaveLength(0);
  });
  it('both fail: SttChainError with the last http status and every attempt', async () => {
    const f = fakeFetch((u) => (isWispr(u) ? json({}, 502) : json({}, 429)));
    const err = await runStt({ file: wav(), lang: 'hi-IN', env: BOTH, fetchImpl: f }).catch((e) => e);
    expect(err).toBeInstanceOf(SttChainError);
    expect(err.status).toBe(429);
    expect(err.tried.map((a: { engine: string }) => a.engine)).toEqual(['wispr', 'sarvam']);
  });
  it('both time out: 502', async () => {
    const hang: Handler = (_u, init) => new Promise<Response>((_r, rej) => init.signal!.addEventListener('abort', () => rej(init.signal!.reason)));
    const err = await runStt({ file: wav(), lang: 'hi-IN', env: BOTH, fetchImpl: fakeFetch(hang), timeoutMs: 20 }).catch((e) => e);
    expect(err.status).toBe(502);
    expect(err.tried.map((a: { error: string }) => a.error)).toEqual(['timeout', 'timeout']);
  });
  it('an empty answer gets a second opinion; two empties mean she said nothing', async () => {
    const f1 = fakeFetch((u) => (isWispr(u) ? json({ text: '' }) : json({ transcript: 'सौ' })));
    expect((await runStt({ file: wav(), lang: 'hi-IN', env: BOTH, fetchImpl: f1 })).transcript).toBe('सौ');
    const f2 = fakeFetch(() => json({ text: '', transcript: '' }));
    const r = await runStt({ file: wav(), lang: 'hi-IN', env: BOTH, fetchImpl: f2 });
    expect(r.transcript).toBe('');
    expect(r.tried).toHaveLength(2);
  });
  it('hints reach both engines', async () => {
    const f = fakeFetch((u) => (isWispr(u) ? json({ text: '' }) : json({ transcript: 'x' })));
    await runStt({ file: wav(), lang: 'hi-IN', env: BOTH, fetchImpl: f, hints: ['सुनीता'] });
    expect(JSON.parse(f.calls[0].init.body as string).context.dictionary_context).toEqual(['सुनीता']);
    expect(JSON.parse((f.calls[1].init.body as FormData).get('keyterms') as string)).toEqual(['सुनीता']);
  });
  it('sends each key only to its own service and in a header', async () => {
    const f = fakeFetch((u) => (isWispr(u) ? json({ text: '' }) : json({ transcript: 'x' })));
    await runStt({ file: wav(), lang: 'hi-IN', env: BOTH, fetchImpl: f });
    const w = f.calls.find((c) => isWispr(c.url))!;
    const s = f.calls.find((c) => !isWispr(c.url))!;
    expect((w.init.headers as Record<string, string>).Authorization).toBe('Bearer wk-secret');
    expect((s.init.headers as Record<string, string>)['api-subscription-key']).toBe('sk-secret');
    expect(JSON.stringify(w.init.headers)).not.toContain('sk-secret');
    expect(JSON.stringify(s.init.headers)).not.toContain('wk-secret');
  });
  it('serverSttEngines respects order, keys and blank keys', () => {
    expect(serverSttEngines({ WISPR_API_KEY: ' ', SARVAM_API_KEY: 'k' })).toEqual(['sarvam']);
    expect(serverSttEngines(BOTH)).toEqual(['wispr', 'sarvam']);
    expect(serverSttEngines({ ...BOTH, STT_ORDER: 'browser,sarvam' })).toEqual(['sarvam']);
  });
});

describe('/api/stt, /api/bench/transcribe with both keys (fake fetch, no real call)', () => {
  const saved = { w: process.env.WISPR_API_KEY, s: process.env.SARVAM_API_KEY, o: process.env.STT_ORDER };
  beforeEach(() => {
    process.env.WISPR_API_KEY = 'wk-secret';
    process.env.SARVAM_API_KEY = 'sk-secret';
    delete process.env.STT_ORDER;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    for (const [k, v] of [['WISPR_API_KEY', saved.w], ['SARVAM_API_KEY', saved.s], ['STT_ORDER', saved.o]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
  const post = (url: string, fields: Record<string, string | Blob>) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.append(k, v);
    return new Request(`http://t${url}`, { method: 'POST', body: form });
  };

  it('stt answers transcript, engine and the attempt list', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((async (u: string) => (isWispr(String(u)) ? json({}, 500) : json({ transcript: 'पांच सौ किस्त' }))) as typeof fetch);
    const { POST } = await import('@/app/api/stt/route');
    const res = await POST(post('/api/stt', { file: blob(wavBytes(0.2, 16000)), lang: 'hi-IN' }));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.transcript).toBe('पांच सौ किस्त');
    expect(body.engine).toBe('sarvam');
    expect(body.tried.map((a: { engine: string; ok: boolean }) => `${a.engine}:${a.ok}`)).toEqual(['wispr:false', 'sarvam:true']);
    expect(JSON.stringify(body)).not.toContain('secret');
  });
  it('stt: every engine down is a clear 5xx with the attempts, no key in it', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({}, 503));
    const { POST } = await import('@/app/api/stt/route');
    const res = await POST(post('/api/stt', { file: blob(wavBytes(0.2, 16000)) }));
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(text).not.toContain('secret');
    expect(JSON.parse(text).tried).toHaveLength(2);
  });
  it('stt: no file is 400', async () => {
    const { POST } = await import('@/app/api/stt/route');
    expect((await POST(post('/api/stt', { lang: 'hi-IN' }))).status).toBe(400);
  });
  it('stt: the client can narrow engines with `engines`', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation((async () => json({ transcript: 's' })) as typeof fetch);
    const { POST } = await import('@/app/api/stt/route');
    const res = await POST(post('/api/stt', { file: blob(wavBytes(0.2, 16000)), engines: JSON.stringify(['sarvam']) }));
    expect((await res.json()).engine).toBe('sarvam');
    expect(spy).toHaveBeenCalledTimes(1);
  });
  it('bench: runs every keyed engine on the same clip and reports each', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((async (u: string) => (isWispr(String(u)) ? json({ text: 'wispr heard' }) : json({ transcript: 'sarvam heard' }))) as typeof fetch);
    const { POST } = await import('@/app/api/bench/transcribe/route');
    const res = await POST(post('/api/bench/transcribe', { file: blob(wavBytes(0.2, 16000)), lang: 'kn-IN' }));
    const body = await res.json();
    expect(body.results.map((r: { engine: string; text: string }) => [r.engine, r.text])).toEqual([
      ['wispr', 'wispr heard'],
      ['sarvam', 'sarvam heard'],
    ]);
    expect(body.results.every((r: { ms: number }) => typeof r.ms === 'number')).toBe(true);
    expect(body.skipped).toEqual([]);
  });
  it('bench: one engine failing is reported, not thrown; unkeyed ones are listed as skipped', async () => {
    delete process.env.WISPR_API_KEY;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({}, 429));
    const { POST } = await import('@/app/api/bench/transcribe/route');
    const body = await (await POST(post('/api/bench/transcribe', { file: blob(wavBytes(0.2, 16000)) }))).json();
    expect(body.results).toEqual([{ engine: 'sarvam', text: '', ms: expect.any(Number), error: 'http 429' }]);
    expect(body.skipped).toEqual([{ engine: 'wispr', reason: 'key not set' }]);
  });
  it('bench: without a file is 400', async () => {
    const { POST } = await import('@/app/api/bench/transcribe/route');
    expect((await POST(post('/api/bench/transcribe', {}))).status).toBe(400);
  });
});

// ---- health record -----------------------------------------------------------------------------------------------

describe('voice health record', () => {
  beforeEach(() => resetVoiceHealth());

  it('starts empty', () => {
    const h = getVoiceHealth();
    expect(h.calls).toEqual([]);
    expect(h.active).toEqual({ stt: null, tts: null });
    expect(h.degraded).toEqual({ stt: false, tts: false });
  });
  it('keeps the last 20 calls, newest last', () => {
    for (let i = 0; i < 30; i++) recordVoiceCall({ kind: 'stt', engine: 'sarvam', ms: i, ok: true });
    const h = getVoiceHealth();
    expect(h.calls).toHaveLength(HEALTH_SIZE);
    expect(h.calls[0].ms).toBe(10);
    expect(h.calls[19].ms).toBe(29);
  });
  it('per-engine stats: calls, failures, median latency of the good calls, last error', () => {
    recordVoiceCall({ kind: 'stt', engine: 'wispr', ms: 900, ok: false, error: 'timeout' });
    recordVoiceCall({ kind: 'stt', engine: 'sarvam', ms: 500, ok: true });
    recordVoiceCall({ kind: 'stt', engine: 'sarvam', ms: 700, ok: true });
    recordVoiceCall({ kind: 'stt', engine: 'sarvam', ms: 300, ok: true });
    recordVoiceCall({ kind: 'stt', engine: 'wispr', ms: 100, ok: false, error: 'http 401' });
    const h = getVoiceHealth();
    expect(h.byEngine.find((e) => e.engine === 'sarvam')).toMatchObject({ calls: 3, failures: 0, p50: 500 });
    expect(h.byEngine.find((e) => e.engine === 'wispr')).toMatchObject({ calls: 2, failures: 2, p50: null, lastError: 'http 401' });
  });
  it('the median of an even count is the mean of the middle two', () => {
    const h = summarize([
      { t: 1, kind: 'stt', engine: 'a', ms: 100, ok: true },
      { t: 2, kind: 'stt', engine: 'a', ms: 200, ok: true },
    ]);
    expect(h.byEngine[0].p50).toBe(150);
  });
  it('calls with no latency (browser) do not count toward the median', () => {
    recordVoiceCall({ kind: 'stt', engine: 'browser', ms: null, ok: true });
    expect(getVoiceHealth().byEngine[0].p50).toBeNull();
  });
  it('active is the last good engine per kind; degraded is the last call failing', () => {
    recordVoiceCall({ kind: 'stt', engine: 'wispr', ms: 1, ok: false, error: 'timeout' });
    recordVoiceCall({ kind: 'stt', engine: 'sarvam', ms: 1, ok: true });
    recordVoiceCall({ kind: 'tts', engine: 'browser', ms: null, ok: true });
    recordVoiceCall({ kind: 'tts', engine: 'sarvam', ms: 1, ok: false, error: 'timeout' });
    const h = getVoiceHealth();
    expect(h.active).toEqual({ stt: 'sarvam', tts: 'browser' });
    expect(h.degraded).toEqual({ stt: false, tts: true });
  });
  it('subscribers are told on every record and the snapshot is stable in between', () => {
    const seen: number[] = [];
    const off = subscribeVoiceHealth(() => seen.push(getVoiceHealth().calls.length));
    const before = getVoiceHealth();
    expect(getVoiceHealth()).toBe(before);
    recordVoiceCall({ kind: 'stt', engine: 'a', ms: 1, ok: true });
    recordVoiceCall({ kind: 'stt', engine: 'a', ms: 1, ok: true });
    off();
    recordVoiceCall({ kind: 'stt', engine: 'a', ms: 1, ok: true });
    expect(seen).toEqual([1, 2]);
    expect(getVoiceHealth()).not.toBe(before);
  });
  it('it never stores text or audio: only engine, timing and outcome', () => {
    recordVoiceCall({ kind: 'stt', engine: 'a', ms: 1, ok: true });
    expect(Object.keys(getVoiceHealth().calls[0]).sort()).toEqual(['engine', 'kind', 'ms', 'ok', 't']);
  });
});

// ---- the client chains -------------------------------------------------------------------------------------------

class FakeIn implements SpeechInput {
  calls = 0;
  constructor(
    public name: string,
    private behave: () => Promise<string>,
    private supported = true,
  ) {}
  isSupported() {
    return this.supported;
  }
  listen(opts: ListenOptions) {
    void opts;
    this.calls++;
    return this.behave();
  }
  stop() {}
  abort() {}
}
class FakeOut implements SpeechOutput {
  spoken: string[] = [];
  constructor(
    public name: string,
    private behave: () => Promise<void> = async () => {},
    private can: (() => Promise<boolean>) | undefined = undefined,
  ) {
    if (can) this.canSpeak = can;
  }
  canSpeak?: (l: string) => Promise<boolean>;
  isSupported() {
    return true;
  }
  async speak(t: string) {
    this.spoken.push(t);
    await this.behave();
  }
  cancel() {}
}

describe('ChainInput', () => {
  const fail = (code: 'service' | 'network' = 'service') => () => Promise.reject(new VoiceError(code));
  it('three stages: wispr fails, sarvam fails, browser answers', async () => {
    const notes: Array<[string, string | null]> = [];
    const chain = new ChainInput([new FakeIn('wispr', fail()), new FakeIn('sarvam', fail('network')), new FakeIn('browser', async () => 'सौ बचत')], {
      onFallback: (a, b) => notes.push([a, b]),
    });
    expect(await chain.listen({ lang: 'hi-IN' })).toBe('सौ बचत');
    expect(notes).toEqual([
      ['wispr', 'sarvam'],
      ['sarvam', 'browser'],
    ]);
  });
  it('every stage failing rethrows the last engine error', async () => {
    const chain = new ChainInput([new FakeIn('a', fail()), new FakeIn('b', fail('network'))]);
    await expect(chain.listen({ lang: 'hi-IN' })).rejects.toMatchObject({ code: 'network' });
  });
  it('a failed stage is skipped for a minute, then tried again', async () => {
    let t = 1000;
    let healthy = false;
    const primary = new FakeIn('wispr', () => (healthy ? Promise.resolve('wispr') : Promise.reject(new VoiceError('service'))));
    const backup = new FakeIn('browser', async () => 'browser');
    const chain = new ChainInput([primary, backup], { now: () => t, cooldownMs: 60_000 });
    expect(await chain.listen({ lang: 'hi-IN' })).toBe('browser');
    expect(await chain.listen({ lang: 'hi-IN' })).toBe('browser');
    expect(primary.calls).toBe(1); // not retried inside the cooldown
    t += 61_000;
    healthy = true;
    expect(await chain.listen({ lang: 'hi-IN' })).toBe('wispr'); // recovered engine is used again
    expect(primary.calls).toBe(2);
  });
  it('mic permission denied is not an engine failure', async () => {
    const chain = new ChainInput([new FakeIn('wispr', () => Promise.reject(new VoiceError('not-allowed'))), new FakeIn('browser', async () => 'x')]);
    await expect(chain.listen({ lang: 'hi-IN' })).rejects.toMatchObject({ code: 'not-allowed' });
  });
  it('unsupported stages are skipped; none supported is an "unsupported" error', async () => {
    const chain = new ChainInput([new FakeIn('a', async () => 'a', false), new FakeIn('b', async () => 'b')]);
    expect(await chain.listen({ lang: 'hi-IN' })).toBe('b');
    const none = new ChainInput([new FakeIn('a', async () => 'a', false)]);
    await expect(none.listen({ lang: 'hi-IN' })).rejects.toMatchObject({ code: 'unsupported' });
    expect(none.isSupported()).toBe(false);
  });
  it('when every stage is cooling down it tries them again instead of giving up', async () => {
    const t = 0;
    const a = new FakeIn('a', fail());
    const chain = new ChainInput([a], { now: () => t });
    await expect(chain.listen({ lang: 'hi-IN' })).rejects.toBeInstanceOf(VoiceError);
    await expect(chain.listen({ lang: 'hi-IN' })).rejects.toBeInstanceOf(VoiceError);
    expect(a.calls).toBe(2);
  });
  it('an empty transcript is a result, not a failure', async () => {
    const a = new FakeIn('wispr', async () => '');
    const b = new FakeIn('browser', async () => 'never');
    expect(await new ChainInput([a, b]).listen({ lang: 'hi-IN' })).toBe('');
    expect(b.calls).toBe(0);
  });
});

describe('ChainOutput', () => {
  beforeEach(() => resetVoiceHealth());
  it('browser speaks when it has a voice', async () => {
    const browser = new FakeOut('browser', undefined, async () => true);
    const sarvam = new FakeOut('sarvam');
    await new ChainOutput([browser, sarvam]).speak('नमस्ते', 'hi-IN');
    expect(browser.spoken).toEqual(['नमस्ते']);
    expect(sarvam.spoken).toEqual([]);
  });
  it('no browser voice for the language: Sarvam speaks, and the miss is recorded', async () => {
    const browser = new FakeOut('browser', undefined, async () => false);
    const sarvam = new FakeOut('sarvam');
    await new ChainOutput([browser, sarvam]).speak('ನಮಸ್ಕಾರ', 'kn-IN');
    expect(browser.spoken).toEqual([]);
    expect(sarvam.spoken).toEqual(['ನಮಸ್ಕಾರ']);
    expect(getVoiceHealth().calls[0]).toMatchObject({ kind: 'tts', engine: 'browser', ok: false, error: 'no-voice' });
  });
  it('browser errors: Sarvam takes over and the failure is remembered for a minute', async () => {
    let t = 0;
    const browser = new FakeOut('browser', () => Promise.reject(new Error('synth died')), async () => true);
    const sarvam = new FakeOut('sarvam');
    const notes: string[] = [];
    const out = new ChainOutput([browser, sarvam], { now: () => t, onFallback: (a, b) => notes.push(`${a}>${b}`) });
    await out.speak('एक', 'hi-IN');
    await out.speak('दो', 'hi-IN');
    expect(sarvam.spoken).toEqual(['एक', 'दो']);
    expect(browser.spoken).toEqual(['एक']);
    expect(notes).toEqual(['browser>sarvam']);
    t += 61_000;
    await out.speak('तीन', 'hi-IN');
    expect(browser.spoken).toEqual(['एक', 'तीन']);
  });
  it('everything fails: resolves quietly (the sentence is on screen), never throws', async () => {
    const out = new ChainOutput([new FakeOut('browser', () => Promise.reject(new Error('x'))), new FakeOut('sarvam', () => Promise.reject(new Error('y')))]);
    await expect(out.speak('x', 'hi-IN')).resolves.toBeUndefined();
  });
  it('no stage at all resolves quietly', async () => {
    await expect(new ChainOutput([]).speak('x', 'hi-IN')).resolves.toBeUndefined();
  });
});
