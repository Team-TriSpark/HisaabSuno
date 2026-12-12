/**
 * One owner for everything the app says out loud. Three things can speak (the browser voice, the word-tracked
 * read-back, and Sarvam audio); each registers here while it talks, so one call stops all of them and the screen can
 * show a Stop bar. Stop-all runs on the Stop bar, on the language switch, on leaving the page, and when the app goes
 * to the background. Found by the team: speech carried on after switching Hindi to English, with no way to stop it.
 */
type Cancel = () => void;

const active = new Map<number, Cancel>();
const subs = new Set<() => void>();
const stopSubs = new Set<() => void>();
let next = 1;

function emit() {
  subs.forEach((f) => f());
}

/** Something starts speaking. Returns the id to pass to end(). */
export function beginSpeech(cancel: Cancel): number {
  const id = next++;
  active.set(id, cancel);
  emit();
  return id;
}

/** It finished (or was cancelled). Safe to call twice. */
export function endSpeech(id: number): void {
  if (active.delete(id)) emit();
}

/** Stop everything that is speaking now. */
export function stopAllSpeech(): void {
  const all = [...active.values()];
  active.clear();
  for (const c of all) {
    try {
      c();
    } catch {
      /* already stopped */
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  emit();
  stopSubs.forEach((f) => {
    try {
      f();
    } catch {
      /* a listener must not break stop */
    }
  });
}

export function isSpeaking(): boolean {
  return active.size > 0;
}

export function subscribeSpeech(cb: () => void): () => void {
  subs.add(cb);
  return () => {
    subs.delete(cb);
  };
}

/** Fires after every stopAllSpeech(), so flows that await speech and then carry on (open the mic, move on) can give up. */
export function onSpeechStopped(cb: () => void): () => void {
  stopSubs.add(cb);
  return () => {
    stopSubs.delete(cb);
  };
}
