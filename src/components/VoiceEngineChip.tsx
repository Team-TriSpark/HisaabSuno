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
    <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-sm">
      <span>
        आवाज़ इंजन<span className="en">Voice engine</span>
      </span>
      <span
        className={`rounded-full px-3 py-1 text-xs font-bold ${engine === "sarvam" ? "bg-turmeric-soft text-ink" : "bg-green-soft text-green-dark"}`}
        aria-live="polite"
      >
        {engine === null ? "…" : engine === "sarvam" ? "Voice engine: Sarvam" : "Voice engine: Browser (free)"}
      </span>
    </div>
  );
}
