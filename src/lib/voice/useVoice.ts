"use client";

import { useEffect, useState } from "react";
import { createBrowserEngine, createVoiceEngine } from "./engine";
import type { VoiceEngine } from "./types";

/**
 * The voice engine for a screen. Starts with the browser engines (so the first tap always works), then
 * switches to Sarvam if /api/voice says a key is set. `fellBack` is true once Sarvam failed.
 */
export function useVoice() {
  const [ref] = useState<{ current: VoiceEngine }>(() => ({ current: createBrowserEngine() }));
  const [label, setLabel] = useState<"browser" | "sarvam">("browser");
  const [fellBack, setFellBack] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/voice")
      .then((r) => r.json())
      .then((j: { engine?: string }) => {
        if (!alive || j.engine !== "sarvam") return;
        ref.current = createVoiceEngine(true, () => setFellBack(true));
        setLabel("sarvam");
      })
      .catch(() => {});
    return () => {
      alive = false;
      ref.current.input.abort();
      ref.current.output.cancel();
    };
  }, [ref]);

  return { voice: ref, label, fellBack };
}
