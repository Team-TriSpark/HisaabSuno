/**
 * Browser speech with word boundaries, for the read-back highlight. Same voice choice, sentence split and
 * hang guards as BrowserSpeechOutput (src/lib/voice/browser.ts), plus `onboundary` -> the index of the word
 * being spoken. Engines that send no boundaries (many Android voices) simply never call onWord, and the
 * screen shows its progress bar instead. Used only when the browser engine is the one speaking.
 */
import { pickVoice, splitSentences } from '../voice/browser';
import { wordIndexAt } from './view';
import { beginSpeech, endSpeech } from '../voice/speech-bus';

let token = 0;

export function trackedSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

/** Stop any tracked speech now (the meeting screen calls this with every cancel). */
export function cancelTracked(): void {
  token++;
  if (trackedSupported()) window.speechSynthesis.cancel();
}

function voices(): Promise<SpeechSynthesisVoice[]> {
  const synth = window.speechSynthesis;
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => resolve(synth.getVoices());
    synth.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 700);
  });
}

export async function speakTracked(text: string, langTag: string, onWord: (i: number) => void): Promise<void> {
  if (!trackedSupported()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const mine = ++token;
  const busId = beginSpeech(cancelTracked);
  try {
    await speakTrackedSentences(text, langTag, onWord, mine);
  } finally {
    endSpeech(busId);
  }
}

async function speakTrackedSentences(text: string, langTag: string, onWord: (i: number) => void, mine: number): Promise<void> {
  const synth = window.speechSynthesis;
  const voice = pickVoice(await voices(), langTag);
  let offset = 0;
  for (const sentence of splitSentences(text)) {
    if (mine !== token) return;
    const at = text.indexOf(sentence, offset);
    const base = at >= 0 ? at : offset;
    let interrupted = false;
    await new Promise<void>((resolve) => {
      const u = new SpeechSynthesisUtterance(sentence);
      u.lang = langTag;
      if (voice) u.voice = voice;
      u.rate = 0.92;
      let finished = false;
      let started = false;
      const t0 = Date.now();
      const done = () => {
        if (finished) return;
        finished = true;
        clearTimeout(guard);
        clearInterval(poll);
        resolve();
      };
      const guard = setTimeout(done, Math.max(4000, sentence.length * 180));
      const poll = setInterval(() => {
        if (mine !== token) return done();
        if (synth.speaking) started = true;
        if (!synth.speaking && !synth.pending && (started || Date.now() - t0 > 2500)) done();
      }, 300);
      u.onstart = () => {
        started = true;
      };
      u.onboundary = (e) => {
        if (mine !== token || (e.name && e.name !== 'word')) return;
        onWord(wordIndexAt(text, base + e.charIndex));
      };
      u.onend = done;
      u.onerror = (e) => {
        if (e.error === 'interrupted' || e.error === 'canceled') interrupted = true;
        done();
      };
      synth.speak(u);
    });
    if (interrupted) return;
    offset = base + sentence.length;
  }
}
