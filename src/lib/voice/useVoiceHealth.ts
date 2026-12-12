"use client";

import { useSyncExternalStore } from "react";
import { getVoiceHealth, subscribeVoiceHealth, type HealthSnapshot } from "./health";

const EMPTY: HealthSnapshot = getVoiceHealth();

/**
 * React hook for the voice chip: the last 20 voice calls and per-engine stats, re-rendering when a call is recorded.
 *   const h = useVoiceHealth();  h.active.stt  // "wispr" | "sarvam" | "browser" | null
 *   h.degraded.stt               // true when the latest listen failed
 *   h.byEngine                   // [{engine, calls, failures, p50, lastError}]
 */
export function useVoiceHealth(): HealthSnapshot {
  return useSyncExternalStore(subscribeVoiceHealth, getVoiceHealth, () => EMPTY);
}
