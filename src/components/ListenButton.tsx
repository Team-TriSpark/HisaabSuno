"use client";

import { useState } from "react";
import { Bi } from "./Bi";
import { SpeakerIcon } from "./Icons";
import { useVoice } from "@/lib/voice/useVoice";

/** "सुनिए / Listen": reads a fixed sentence aloud (passbook balances). */
export function ListenButton({ text, lang }: { text: string; lang: string }) {
  const { voice } = useVoice();
  const [speaking, setSpeaking] = useState(false);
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
    <button type="button" onClick={go} disabled={speaking} className="btn btn-primary on-dark w-full !min-h-16 text-lg" aria-live="polite">
      <SpeakerIcon /> {speaking ? <Bi hi="बोल रही हूँ…" en="Speaking…" /> : <Bi hi="सुनिए" en="Listen to my balance" />}
    </button>
  );
}
