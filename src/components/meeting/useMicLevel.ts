"use client";

import { useEffect, useState, type RefObject } from "react";

/**
 * Live microphone level while listening, written straight to a CSS variable (--lvl, 0..1) on `ref` every frame,
 * so React never re-renders per frame and the ring animates through transform only.
 *
 * The mic is opened only while `active`, and closed (tracks stopped, AudioContext closed) the moment it ends.
 * Returns "live" when the level drives the ring, or "pulse" when it cannot (permission denied, no
 * getUserMedia, or Android, where a second capture beside Chrome's speech recogniser can starve the
 * recogniser of audio: reliability first, so the ring falls back to the CSS pulse there).
 */
export function useMicLevel(ref: RefObject<HTMLElement | null>, active: boolean): "live" | "pulse" {
  const [mode, setMode] = useState<"live" | "pulse">("pulse");

  useEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || /Android/i.test(navigator.userAgent)) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let raf = 0;
    let stopped = false;

    navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .then((s) => {
        if (stopped) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        ctx = new Ctx();
        const src = ctx.createMediaStreamSource(s);
        const an = ctx.createAnalyser();
        an.fftSize = 512;
        src.connect(an);
        const buf = new Uint8Array(an.fftSize);
        let smooth = 0;
        setMode("live");
        const tick = () => {
          an.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) {
            const v = (buf[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / buf.length);
          // speech sits around 0.02-0.2 rms: map to 0..1 with a soft knee, smooth the fall
          const target = Math.min(1, rms * 6);
          smooth = target > smooth ? target : smooth * 0.85 + target * 0.15;
          el.style.setProperty("--lvl", smooth.toFixed(3));
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      })
      .catch(() => setMode("pulse"));

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close().catch(() => {});
      el.style.setProperty("--lvl", "0");
      setMode("pulse");
    };
  }, [ref, active]);

  return mode;
}
