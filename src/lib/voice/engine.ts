/**
 * Picks the voice engine. Default: browser (free, no keys). With a Sarvam key on the server the client
 * uses Sarvam first and falls back to the browser engines on any error. A meeting is never blocked.
 */
import { BrowserSpeechInput, BrowserSpeechOutput } from './browser';
import { SarvamSpeechInput, SarvamSpeechOutput } from './sarvam';
import { VoiceError, type ListenOptions, type SpeechInput, type SpeechOutput, type VoiceEngine } from './types';

/** Errors that mean "this engine is unavailable", as opposed to "she did not speak" or "mic denied". */
function engineFailure(e: unknown): boolean {
  return e instanceof VoiceError && (e.code === 'service' || e.code === 'network' || e.code === 'unsupported');
}

export class FallbackInput implements SpeechInput {
  readonly name: string;
  private failed = false;
  private active: SpeechInput;

  constructor(
    private primary: SpeechInput,
    private fallback: SpeechInput,
    private onFallback: () => void,
  ) {
    this.name = primary.name;
    this.active = primary;
  }

  isSupported(): boolean {
    return this.primary.isSupported() || this.fallback.isSupported();
  }

  async listen(opts: ListenOptions): Promise<string> {
    if (!this.failed && this.primary.isSupported()) {
      this.active = this.primary;
      try {
        return await this.primary.listen(opts);
      } catch (e) {
        if (!engineFailure(e)) throw e;
        this.failed = true;
        this.onFallback();
      }
    }
    this.active = this.fallback;
    return this.fallback.listen(opts);
  }

  stop(): void {
    this.active.stop();
  }
  abort(): void {
    this.active.abort();
  }
}

export class FallbackOutput implements SpeechOutput {
  readonly name: string;
  private failed = false;
  private active: SpeechOutput;

  constructor(
    private primary: SpeechOutput,
    private fallback: SpeechOutput,
    private onFallback: () => void,
  ) {
    this.name = primary.name;
    this.active = primary;
  }

  isSupported(): boolean {
    return this.primary.isSupported() || this.fallback.isSupported();
  }

  async speak(text: string, langTag: string): Promise<void> {
    if (!this.failed && this.primary.isSupported()) {
      this.active = this.primary;
      try {
        return await this.primary.speak(text, langTag);
      } catch {
        this.failed = true;
        this.onFallback();
      }
    }
    this.active = this.fallback;
    return this.fallback.speak(text, langTag);
  }

  cancel(): void {
    this.active.cancel();
    if (this.active !== this.fallback) this.fallback.cancel();
  }
}

export function createBrowserEngine(): VoiceEngine {
  return { input: new BrowserSpeechInput(), output: new BrowserSpeechOutput(), label: 'browser' };
}

/** `sarvamKeySet` comes from GET /api/voice. `onFallback` shows "Sarvam unavailable, using browser voice". */
export function createVoiceEngine(sarvamKeySet: boolean, onFallback: () => void): VoiceEngine {
  const browser = createBrowserEngine();
  if (!sarvamKeySet) return browser;
  return {
    input: new FallbackInput(new SarvamSpeechInput(), browser.input, onFallback),
    output: new FallbackOutput(new SarvamSpeechOutput(), browser.output, onFallback),
    label: 'sarvam',
  };
}
