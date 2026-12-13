"use client";

import { useEffect, useState } from "react";
import { Bi } from "./Bi";
import { SpeakerIcon, StopIcon } from "./Icons";
import { onSpeechStopped, stopAllSpeech } from "@/lib/voice/speech-bus";
import { useVoice } from "@/lib/voice/useVoice";

/** "सुनिए / Listen": reads a fixed sentence aloud (passbook balances). */
export function ListenButton({ text, lang }: { text: string; lang: string }) {
  const { voice } = useVoice();
  const [speaking, setSpeaking] = useState(false);
  // Stop (here, on the Stop bar, or a language switch) ends it even if the engine never reports back
  useEffect(() => onSpeechStopped(() => setSpeaking(false)), []);
  async function go() {
    setSpeaking(true);
    try {
      await voice.current.output.speak(text, lang);
    } catch {
      /* the text is on screen */
    }
    setSpeaking(false);
  }
  return (
    <button type="button" onClick={speaking ? stopAllSpeech : go} className="btn btn-primary on-dark w-full !min-h-16 text-lg" aria-live="polite">
      {speaking ? <StopIcon /> : <SpeakerIcon />} {speaking ? <Bi hi="रोकें" en="Stop" /> : <Bi hi="सुनिए" en="Listen to my balance" />}
    </button>
  );
}
