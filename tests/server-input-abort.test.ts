import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServerSpeechInput } from '@/lib/voice/server';

afterEach(() => vi.unstubAllGlobals());

describe('ServerSpeechInput abort during the permission prompt', () => {
  it('releases the microphone and records nothing when abort() lands while getUserMedia is pending', async () => {
    const stop = vi.fn();
    let grant!: (s: unknown) => void;
    const pending = new Promise((r) => (grant = r));
    const recorderCtor = vi.fn();
    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => pending } });
    vi.stubGlobal('MediaRecorder', recorderCtor);

    const input = new ServerSpeechInput(['sarvam']);
    const p = input.listen({ lang: 'hi-IN' });
    input.abort(); // e.g. Stop pressed or the screen left before she allowed the mic
    grant({ getTracks: () => [{ stop }, { stop }] });

    await expect(p).resolves.toBe('');
    expect(stop).toHaveBeenCalledTimes(2);
    expect(recorderCtor).not.toHaveBeenCalled();
  });
});
