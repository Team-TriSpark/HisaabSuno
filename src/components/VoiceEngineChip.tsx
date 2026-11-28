"use client";

import { useEffect, useState } from "react";

/** "Voice engine: Browser (free) / Sarvam". Reads /api/voice. */
export function VoiceEngineChip() {
  const [engine, setEngine] = useState<"browser" | "sarvam" | null>(null);
  useEffect(() => {
    fetch("/api/voice")
      .then((r) => r.json())
      .then((j) => setEngine(j.engine === "sarvam" ? "sarvam" : "browser"))
      .catch(() => setEngine("browser"));
  }, []);
  return (
    <div className="engine-line">
      <span>
        आवाज़ इंजन<span className="en" lang="en">Voice engine</span>
      </span>
      <span
        className="text-right font-semibold text-green-dark"
        aria-live="polite"
      >
        {engine === null ? "…" : engine === "sarvam" ? "Sarvam" : "Browser (free)"}
      </span>
    </div>
  );
}
