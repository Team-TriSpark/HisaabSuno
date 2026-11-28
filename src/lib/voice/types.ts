/**
 * Voice layer interfaces. The meeting screen only knows these two, so engines can be swapped:
 * browser Web Speech (default, no keys), or Sarvam through our own /api/stt and /api/tts (optional).
 */

export type VoiceErrorCode =
  | 'unsupported' // no Web Speech / MediaRecorder in this browser
  | 'not-allowed' // microphone permission denied
  | 'audio-capture' // no microphone
  | 'network' // recogniser could not reach its service
  | 'service' // engine refused (e.g. Sarvam key not set, 5xx)
  | 'unknown';

export class VoiceError extends Error {
  constructor(
    public code: VoiceErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'VoiceError';
  }
}

export interface ListenOptions {
  /** BCP-47, e.g. "hi-IN" */
  lang: string;
  /** called with the running transcript while she speaks */
  onInterim?: (text: string) => void;
  /** hard stop after this many ms; resolves with what was heard so far */
  maxMs?: number;
}

export interface SpeechInput {
  readonly name: string;
  isSupported(): boolean;
  /** Resolves with the final transcript ("" when nothing was heard). Rejects with VoiceError. */
  listen(opts: ListenOptions): Promise<string>;
  /** stop early and resolve with what was heard */
  stop(): void;
  /** stop and discard */
  abort(): void;
}

export interface SpeechOutput {
  readonly name: string;
  isSupported(): boolean;
  /** Resolves when the speech has ended (or failed: speaking must never block the meeting). */
  speak(text: string, langTag: string): Promise<void>;
  cancel(): void;
}

export interface VoiceEngine {
  input: SpeechInput;
  output: SpeechOutput;
  /** "browser" | "sarvam" */
  label: 'browser' | 'sarvam';
}
