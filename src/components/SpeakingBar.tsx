"use client";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { Bi } from "@/components/Bi";
import { SpeakerIcon, StopIcon } from "@/components/Icons";
import { isSpeaking, stopAllSpeech, subscribeSpeech } from "@/lib/voice/speech-bus";

/**
 * Whenever the app is talking, a small bar says so and offers Stop, on every page. Speech also stops by itself when
 * the screen language changes, when she leaves the page, when the app goes to the background, and on Esc.
 */
export function SpeakingBar() {
  const speaking = useSyncExternalStore(subscribeSpeech, isSpeaking, () => false);
  const pathname = usePathname();

  // leaving a page: what it was saying no longer belongs on screen
  useEffect(() => stopAllSpeech, [pathname]);

  useEffect(() => {
    // the हिंदी/English switch (any copy of it) flips <html data-ui>: Hindi speech must not carry on under English
    const mo = new MutationObserver(() => stopAllSpeech());
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-ui"] });
    const onHide = () => document.visibilityState === "hidden" && stopAllSpeech();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && isSpeaking() && stopAllSpeech();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", stopAllSpeech);
    window.addEventListener("keydown", onKey);
    return () => {
      mo.disconnect();
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", stopAllSpeech);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  if (!speaking) return null;
  return (
    <div className="speaking-bar no-print" role="status" aria-live="polite">
      <SpeakerIcon size={20} className="speaking-bar-icon" />
      <Bi hi="बोल रहा है…" en="Speaking…" />
      <button type="button" className="speaking-bar-stop" onClick={stopAllSpeech}>
        <StopIcon size={18} /> <Bi hi="रोकें" en="Stop" />
      </button>
    </div>
  );
}
