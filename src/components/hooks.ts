"use client";

import { useSyncExternalStore } from "react";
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
