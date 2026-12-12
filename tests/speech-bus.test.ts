import { describe, expect, it, vi } from 'vitest';
import { beginSpeech, endSpeech, isSpeaking, onSpeechStopped, stopAllSpeech, subscribeSpeech } from '@/lib/voice/speech-bus';
import { pickVoice, voiceScore } from '@/lib/voice/browser';

describe('speech bus', () => {
  it('tracks who is speaking and notifies on change', () => {
    const seen: boolean[] = [];
    const off = subscribeSpeech(() => seen.push(isSpeaking()));
    const id = beginSpeech(() => {});
    expect(isSpeaking()).toBe(true);
    endSpeech(id);
    endSpeech(id); // second end is a no-op
    expect(isSpeaking()).toBe(false);
    expect(seen).toEqual([true, false]);
    off();
  });

  it('stopAllSpeech cancels every speaker, even if one throws', () => {
    const a = vi.fn();
    const b = vi.fn(() => {
      throw new Error('gone');
    });
    beginSpeech(a);
    beginSpeech(b);
    stopAllSpeech();
    expect(a).toHaveBeenCalledOnce();
    expect(b).toHaveBeenCalledOnce();
    expect(isSpeaking()).toBe(false);
  });
});

const v = (name: string, lang: string, localService = true) => ({ name, lang, localService }) as SpeechSynthesisVoice;

describe('natural voice ranking', () => {
  it('scores neural and Google voices above old local voices', () => {
    expect(voiceScore(v('Microsoft Swara Online (Natural) - Hindi (India)', 'hi-IN', false))).toBe(3);
    expect(voiceScore(v('Google हिन्दी', 'hi-IN', false))).toBe(2);
    expect(voiceScore(v('Microsoft Hemant - Hindi (India)', 'hi-IN'))).toBe(0);
  });

  it('picks the most natural voice for the language', () => {
    const list = [v('Microsoft Hemant - Hindi (India)', 'hi-IN'), v('Google हिन्दी', 'hi-IN', false), v('Microsoft Swara Online (Natural) - Hindi (India)', 'hi-IN', false)];
    expect(pickVoice(list, 'hi-IN')?.name).toContain('Swara');
    expect(pickVoice(list.slice(0, 2), 'hi-IN')?.name).toBe('Google हिन्दी');
    expect(pickVoice(list, 'mr-IN')?.name).toContain('Swara');
  });

  it('onSpeechStopped fires on stopAllSpeech until unsubscribed, and survives a throwing listener', () => {
    const a = vi.fn(() => {
      throw new Error('bad');
    });
    const b = vi.fn();
    const offA = onSpeechStopped(a);
    const offB = onSpeechStopped(b);
    stopAllSpeech();
    expect(a).toHaveBeenCalledOnce();
    expect(b).toHaveBeenCalledOnce();
    offA();
    offB();
    stopAllSpeech();
    expect(b).toHaveBeenCalledOnce();
  });
});
