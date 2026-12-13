import { describe, expect, it } from 'vitest';
import { sarvamListenLang } from '@/lib/voice/stt-chain';

describe('Sarvam listening language', () => {
  it('detects the language by default, whatever the screen language', () => {
    expect(sarvamListenLang('hi-IN', {})).toBe('unknown');
    expect(sarvamListenLang('en-IN', { SARVAM_STT_LANG: ' ' })).toBe('unknown');
    expect(sarvamListenLang('hi-IN', { SARVAM_STT_LANG: 'unknown' })).toBe('unknown');
  });
  it('can follow the request or a fixed tag when the owner sets it', () => {
    expect(sarvamListenLang('kn-IN', { SARVAM_STT_LANG: 'request' })).toBe('kn-IN');
    expect(sarvamListenLang('hi-IN', { SARVAM_STT_LANG: 'mr-IN' })).toBe('mr-IN');
  });
});
