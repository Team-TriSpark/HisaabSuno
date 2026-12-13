"use client";

import { useEffect, useState } from "react";
import { Bi } from "./Bi";
import { PrivacyPrompt } from "./PrivacyPrompt";
import { SpeakerIcon, StopIcon } from "./Icons";
import { onSpeechStopped, stopAllSpeech } from "@/lib/voice/speech-bus";
import { readChoice, writeChoice } from "@/lib/privacy";
import { useVoice } from "@/lib/voice/useVoice";

/**
 * "सुनिए / Listen": reads a fixed sentence aloud (passbook balances). A balance is private, so the first time in a browser
 * session it asks "read aloud?"; the answer is remembered until the tab closes. "Screen only" shows the sentence instead.
 */
export function ListenButton({ text, lang, nameHi, nameEn }: { text: string; lang: string; nameHi: string; nameEn: string }) {
  const { voice } = useVoice();
  const [speaking, setSpeaking] = useState(false);
  const [asking, setAsking] = useState(false);
  const [shown, setShown] = useState(false);
  // Stop (here, on the Stop bar, or a language switch) ends it even if the engine never reports back
  useEffect(() => onSpeechStopped(() => setSpeaking(false)), []);
  function start() {
    const choice = readChoice(typeof window === "undefined" ? null : window.sessionStorage);
    if (choice === null) return setAsking(true);
    if (choice === "screen") return setShown(true);
    return go();
  }
  function choose(speak: boolean) {
    writeChoice(window.sessionStorage, speak ? "speak" : "screen");
    setAsking(false);
    if (speak) void go();
    else setShown(true);
  }
  async function go() {
    setShown(false);
    setSpeaking(true);
    try {
      await voice.current.output.speak(text, lang);
    } catch {
      /* the text is on screen */
    }
    setSpeaking(false);
  }
  return (
    <>
      <button type="button" onClick={speaking ? stopAllSpeech : start} className="btn btn-primary on-dark w-full !min-h-16 text-lg" aria-live="polite">
        {speaking ? <StopIcon /> : <SpeakerIcon />} {speaking ? <Bi hi="रोकें" en="Stop" /> : <Bi hi="सुनिए" en="Listen to my balance" />}
      </button>
      {asking && <PrivacyPrompt nameHi={nameHi} nameEn={nameEn} onChoose={choose} />}
      {shown && (
        <p className="mtg-status mt-3" data-tone="ok" lang={lang} aria-live="polite">
          {text}
        </p>
      )}
    </>
  );
}
