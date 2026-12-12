"use client";

import { useEffect, useState } from "react";
import { createBrowserEngine, createVoiceEngine } from "./engine";
import type { VoiceInfo } from "./order";
import type { VoiceEngine } from "./types";

/**
 * The voice engine for a screen. Starts with the browser engines (so the first tap always works), then switches to the
 * chain /api/voice describes (Wispr -> Sarvam -> browser for listening; browser -> Sarvam for speaking).
 *   label     the first engine tried for listening: "browser" | "sarvam" | "wispr"
 *   fellBack  true once any server engine failed and another took over
 *   fallbackNote  e.g. "wispr unavailable, using sarvam" (null until something fell back)
 *   info      the order the server reported
 * For the live engine health (last 20 calls, per-engine latency) use useVoiceHealth().
 */
export function useVoice() {
  const [ref] = useState<{ current: VoiceEngine }>(() => ({ current: createBrowserEngine() }));
  const [label, setLabel] = useState<"browser" | "sarvam" | "wispr">("browser");
  const [fellBack, setFellBack] = useState(false);
  const [fallbackNote, setFallbackNote] = useState<string | null>(null);
  const [info, setInfo] = useState<VoiceInfo | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/voice")
      .then((r) => r.json())
      .then((j: VoiceInfo) => {
        if (!alive || !Array.isArray(j.sttOrder)) return;
        setInfo(j);
        // nothing but the browser to chain: keep the engine we already have
        if (j.sttOrder.length === 1 && j.ttsOrder.length === 1) return;
        ref.current = createVoiceEngine(j, (from, to) => {
          setFellBack(true);
          setFallbackNote(`${from} unavailable${to ? `, using ${to}` : ""}`);
        });
        setLabel(ref.current.label);
      })
      .catch(() => {});
    return () => {
      alive = false;
      ref.current.input.abort();
      ref.current.output.cancel();
    };
  }, [ref]);

  return { voice: ref, label, fellBack, fallbackNote, info };
}
