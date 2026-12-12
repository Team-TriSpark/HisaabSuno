"use client";
import { useEffect, useState } from "react";
import { Bi } from "@/components/Bi";

/** "Entered in LokOS" tick for one screen, remembered on this device so the e-bookkeeper can stop and resume. */
export function StepDone({ meetingId, step }: { meetingId: number; step: number }) {
  const key = `hs_lokos_${meetingId}`;
  const [done, setDone] = useState(false);
  useEffect(() => {
    try {
      setDone((JSON.parse(localStorage.getItem(key) ?? "[]") as number[]).includes(step));
    } catch {
      /* storage blocked: the tick just is not remembered */
    }
  }, [key, step]);
  function toggle(v: boolean) {
    setDone(v);
    try {
      const all = new Set(JSON.parse(localStorage.getItem(key) ?? "[]") as number[]);
      if (v) all.add(step);
      else all.delete(step);
      localStorage.setItem(key, JSON.stringify([...all]));
    } catch {
      /* ignore */
    }
  }
  return (
    <label className="lokos-done no-print">
      <input type="checkbox" checked={done} onChange={(e) => toggle(e.target.checked)} />
      <Bi hi="LokOS में भर दिया" en="Entered in LokOS" />
    </label>
  );
}
