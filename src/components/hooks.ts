"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { soundOn, SOUND_KEY } from "@/lib/client/tour";
import { getUiLang } from "@/lib/ui-lang";
import { useVoice } from "@/lib/voice/useVoice";

const subscribeUi = (cb: () => void) => {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-ui"] });
  return () => mo.disconnect();
};

/** True on the English screen. Hydration-safe and follows the हिं/EN switch. */
export function useUiEn(): boolean {
  return useSyncExternalStore(subscribeUi, () => getUiLang() === "en", () => false);
}

const subscribeOnline = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

/** navigator.onLine, live. Assumes online on the server. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

/** Speak a Hindi/English pair in the screen language. Never throws: the words are always on screen too. */
export function useSay() {
  const { voice, label } = useVoice();
  const say = async (hi: string, en: string, hiTag = "hi-IN") => {
    const isEn = getUiLang() === "en";
    try {
      await voice.current.output.speak(isEn ? en : hi, isEn ? "en-IN" : hiTag);
    } catch {
      /* on screen already */
    }
  };
  return { say, voice, label, stop: () => voice.current.output.cancel() };
}

/**
 * Spoken help that can always be stopped: speak(hi, en) in the screen language (en-IN on the English screen),
 * stop() cuts it off. `speaking` drives a Listen / Stop button. Reading never waits on it.
 */
export function useSpeaker() {
  const { say, stop: cancel } = useSay();
  const [speaking, setSpeaking] = useState(false);
  const run = useRef(0);
  const stop = () => {
    run.current++;
    cancel();
    setSpeaking(false);
  };
  const speak = async (hi: string, en: string) => {
    cancel();
    const r = ++run.current;
    setSpeaking(true);
    await say(hi, en);
    if (run.current === r) setSpeaking(false);
  };
  return { speak, stop, speaking };
}

const soundSubs = new Set<() => void>();
const subscribeSound = (cb: () => void) => {
  soundSubs.add(cb);
  return () => {
    soundSubs.delete(cb);
  };
};
const storage = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/** Whether help speaks by itself on Next (on unless she switched it off). Remembered on this phone. */
export function useSoundPref(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribeSound, () => soundOn(storage()), () => true);
  const set = (v: boolean) => {
    try {
      storage()?.setItem(SOUND_KEY, v ? "1" : "0");
    } catch {
      /* fine */
    }
    soundSubs.forEach((f) => f());
  };
  return [on, set];
}
