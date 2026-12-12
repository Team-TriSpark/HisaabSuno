import { afterEach, describe, expect, it, vi } from 'vitest';
import { pickVoice, splitSentences } from '@/lib/voice/browser';
import { ChainInput, ChainOutput } from '@/lib/voice/engine';
import { VoiceError, type ListenOptions, type SpeechInput, type SpeechOutput } from '@/lib/voice/types';
import { buildSttRequest, buildTtsRequest, sarvamSpeak, sarvamTranscribe } from '@/lib/sarvam';

const v = (lang: string, name = lang) => ({ lang, name }) as SpeechSynthesisVoice;

describe('pickVoice', () => {
  const voices = [v('en-US'), v('hi-IN', 'Google Hindi'), v('hi_IN', 'Other'), v('bn-IN'), v('en-IN')];
  it('picks hi-IN when it exists', () => expect(pickVoice(voices, 'hi-IN')?.name).toBe('Google Hindi'));
  it('picks bn-IN for Bengali', () => expect(pickVoice(voices, 'bn-IN')?.lang).toBe('bn-IN'));
  it('Marathi falls back to a Hindi voice', () => expect(pickVoice(voices, 'mr-IN')?.lang.startsWith('hi')).toBe(true));
  it('returns null (browser default voice) when nothing fits', () => {
    expect(pickVoice([v('en-US')], 'hi-IN')).toBeNull();
    expect(pickVoice([], 'hi-IN')).toBeNull();
    expect(pickVoice([v('en-US')], 'mr-IN')).toBeNull();
  });
  it('accepts underscore tags', () => expect(pickVoice([v('hi_IN', 'x')], 'hi-IN')?.name).toBe('x'));
});

describe('splitSentences', () => {
  it('splits a Hindi read-back at the danda and question mark', () => {
    expect(splitSentences('सुनीता जी, आज आपने 100 रुपये बचत जमा की। अब आपकी कुल बचत 2400 रुपये है। सही है?')).toEqual([
      'सुनीता जी, आज आपने 100 रुपये बचत जमा की।',
      'अब आपकी कुल बचत 2400 रुपये है।',
      'सही है?',
    ]);
  });
});

class FakeInput implements SpeechInput {
  name = 'fake';
  calls = 0;
  constructor(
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

describe('Sarvam falls back to the browser engine', () => {
  it('a service error switches to the browser input once and notifies', async () => {
    const onFallback = vi.fn();
    const sarvam = new FakeInput(() => Promise.reject(new VoiceError('service', 'stt 503')));
    const browser = new FakeInput(() => Promise.resolve('सौ बचत'));
    const input = new ChainInput([sarvam, browser], { onFallback });
    expect(await input.listen({ lang: 'hi-IN' })).toBe('सौ बचत');
    expect(await input.listen({ lang: 'hi-IN' })).toBe('सौ बचत');
    expect(onFallback).toHaveBeenCalledTimes(1);
    expect(sarvam.calls).toBe(1); // not retried after it failed
    expect(browser.calls).toBe(2);
  });
  it('mic permission denied is NOT a Sarvam failure and is rethrown', async () => {
    const sarvam = new FakeInput(() => Promise.reject(new VoiceError('not-allowed')));
    const input = new ChainInput([sarvam, new FakeInput(() => Promise.resolve('x'))], { onFallback: vi.fn() });
    await expect(input.listen({ lang: 'hi-IN' })).rejects.toMatchObject({ code: 'not-allowed' });
  });
  it('an unsupported primary goes straight to the fallback', async () => {
    const input = new ChainInput([new FakeInput(() => Promise.resolve('p'), false), new FakeInput(() => Promise.resolve('b'))], { onFallback: vi.fn() });
    expect(await input.listen({ lang: 'hi-IN' })).toBe('b');
  });
  it('output falls back on any error', async () => {
    const spoken: string[] = [];
    const bad: SpeechOutput = { name: 'sarvam', isSupported: () => true, speak: () => Promise.reject(new Error('503')), cancel() {} };
    const good: SpeechOutput = { name: 'browser', isSupported: () => true, speak: async (t) => void spoken.push(t), cancel() {} };
    const onFallback = vi.fn();
    const out = new ChainOutput([bad, good], { onFallback });
    await out.speak('नमस्ते', 'hi-IN');
    await out.speak('दोबारा', 'hi-IN');
    expect(spoken).toEqual(['नमस्ते', 'दोबारा']);
    expect(onFallback).toHaveBeenCalledTimes(1);
  });
});

describe('Sarvam request shapes (from docs/SARVAM_FACTS.md; mocked fetch, no real call)', () => {
  it('STT request', () => {
    const { url, init } = buildSttRequest(new Blob(['x']), 'hi-IN', 'KEY');
    expect(url).toBe('https://api.sarvam.ai/speech-to-text');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['api-subscription-key']).toBe('KEY');
    const form = init.body as FormData;
    expect(form.get('model')).toBe('saaras:v4');
    expect(form.get('language_code')).toBe('hi-IN');
    expect(form.get('file')).toBeInstanceOf(Blob);
  });
  it('TTS request', () => {
    const { url, init } = buildTtsRequest('नमस्ते', 'mr-IN', 'KEY');
    expect(url).toBe('https://api.sarvam.ai/text-to-speech');
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ text: 'नमस्ते', language_code: 'mr-IN', model: 'bulbul:v4-flash', speaker: 'ishita_mr_conversational', enable_preprocessing: true });
    expect((init.headers as Record<string, string>)['api-subscription-key']).toBe('KEY');
  });
  it('reads transcript and audios[0]', async () => {
    const ok = (j: unknown) => (async () => new Response(JSON.stringify(j), { status: 200 })) as typeof fetch;
    expect(await sarvamTranscribe(new Blob(['x']), 'hi-IN', 'K', ok({ transcript: ' सौ बचत ' }))).toBe('सौ बचत');
    expect(await sarvamSpeak('x', 'hi-IN', 'K', ok({ audios: ['QUJD'] }))).toBe('QUJD');
  });
  it('upstream errors throw', async () => {
    const bad = (async () => new Response('{}', { status: 429 })) as typeof fetch;
    await expect(sarvamTranscribe(new Blob(['x']), 'hi-IN', 'K', bad)).rejects.toMatchObject({ status: 429 });
    await expect(sarvamSpeak('x', 'hi-IN', 'K', (async () => new Response('{"audios":[]}')) as typeof fetch)).rejects.toThrow();
  });
});

describe('/api/stt, /api/tts and /api/voice with no key', () => {
  const saved = process.env.SARVAM_API_KEY;
  afterEach(() => {
    if (saved === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = saved;
  });

  it('stt and tts return 503 {error: "key not set"}', async () => {
    delete process.env.SARVAM_API_KEY;
    const stt = await import('@/app/api/stt/route');
    const tts = await import('@/app/api/tts/route');
    const a = await stt.POST(new Request('http://t/api/stt', { method: 'POST', body: new FormData() }));
    expect(a.status).toBe(503);
    expect(await a.json()).toEqual({ error: 'key not set' });
    const b = await tts.POST(new Request('http://t/api/tts', { method: 'POST', body: JSON.stringify({ text: 'x' }) }));
    expect(b.status).toBe(503);
    expect(await b.json()).toEqual({ error: 'key not set' });
  });
  it('a whitespace-only key counts as not set', async () => {
    process.env.SARVAM_API_KEY = '   ';
    const tts = await import('@/app/api/tts/route');
    expect((await tts.POST(new Request('http://t', { method: 'POST', body: '{}' }))).status).toBe(503);
  });
  it('voice route reports the engine without leaking the key', async () => {
    const voice = await import('@/app/api/voice/route');
    delete process.env.SARVAM_API_KEY;
    expect(await (await voice.GET()).json()).toMatchObject({ engine: 'browser', sarvamKeySet: false, wisprKeySet: false, sttOrder: ['browser'], ttsOrder: ['browser'] });
    process.env.SARVAM_API_KEY = 'secret-123';
    const res = await voice.GET();
    const text = await res.text();
    expect(JSON.parse(text)).toMatchObject({ engine: 'sarvam', sarvamKeySet: true, sttOrder: ['sarvam', 'browser'], ttsOrder: ['sarvam', 'browser'] });
    expect(text).not.toContain('secret-123');
  });
  it('with a key but a failing upstream the route answers an error, not a crash', async () => {
    process.env.SARVAM_API_KEY = 'k';
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 500 }));
    const tts = await import('@/app/api/tts/route');
    const r = await tts.POST(new Request('http://t', { method: 'POST', body: JSON.stringify({ text: 'x' }) }));
    expect(r.status).toBe(500);
    spy.mockRestore();
  });
});
