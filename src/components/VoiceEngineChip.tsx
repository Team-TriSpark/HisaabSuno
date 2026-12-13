"use client";

import { useEffect, useState } from "react";
import { Bi } from "./Bi";

/** "Voice engine: Browser (free) / Sarvam". Reads /api/voice. */
export function VoiceEngineChip() {
  const [engine, setEngine] = useState<"browser" | "sarvam" | "wispr" | null>(null);
  useEffect(() => {
    fetch("/api/voice")
      .then((r) => r.json())
      .then((j) => setEngine(j.engine === "sarvam" || j.engine === "wispr" ? j.engine : "browser"))
      .catch(() => setEngine("browser"));
  }, []);
  return (
    <div className="engine-line">
      <span>
        <Bi hi="आवाज़ इंजन" en="Voice engine" />
      </span>
      <span
        className="text-right font-semibold text-green-dark"
        aria-live="polite"
      >
        {engine === null ? "…" : engine === "sarvam" ? "Sarvam" : engine === "wispr" ? "Wispr Flow" : <Bi hi="ब्राउज़र (मुफ़्त)" en="Browser (free)" />}
      </span>
    </div>
  );
}
