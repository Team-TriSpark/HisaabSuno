"use client";
import { useSyncExternalStore } from "react";
import { Bi } from "@/components/Bi";

const EVENT = "hs-lokos-ticks";

function read(key: string): number[] {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]") as number[];
  } catch {
    return []; // storage blocked: ticks are just not remembered
  }
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

/** "Entered in LokOS" tick for one screen, remembered on this device so the e-bookkeeper can stop and resume. */
export function StepDone({ meetingId, step }: { meetingId: number; step: number }) {
  const key = `hs_lokos_${meetingId}`;
  const done = useSyncExternalStore(subscribe, () => read(key).includes(step), () => false);
  function toggle(v: boolean) {
    const all = new Set(read(key));
    if (v) all.add(step);
    else all.delete(step);
    try {
      localStorage.setItem(key, JSON.stringify([...all]));
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event(EVENT));
  }
  return (
    <label className="lokos-done no-print">
      <input type="checkbox" checked={done} onChange={(e) => toggle(e.target.checked)} />
      <Bi hi="LokOS में भर दिया" en="Entered in LokOS" />
    </label>
  );
}
