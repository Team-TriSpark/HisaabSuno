"use client";

import { useEffect, useRef } from "react";
import { BoxIcon, CoinIcon, SpeakerIcon } from "@/components/Icons";
import { Bi } from "@/components/Bi";
import { formatIndian } from "@/lib/readback";
import { countValue, splitWords } from "@/lib/client/view";

/**
 * The read-back sentence. While it is spoken, the word being said is underlined in green (from the speech
 * engine's word boundaries), or, when the engine gives none, a thin bar fills over the estimated time.
 */
export function ReadbackLine({ text, lang, word, speaking, estMs }: { text: string; lang: string; word: number | null; speaking: boolean; estMs: number }) {
  const words = splitWords(text);
  const showBar = speaking && word === null;
  return (
    <div className="readback">
      <p className="slip-readback">
        <SpeakerIcon />
        <span lang={lang}>
          {words.map((w, i) => (
            <span key={i} className={speaking && word !== null && i === Math.min(word, words.length - 1) ? "rb-word is-now" : speaking && word !== null && i < word ? "rb-word is-said" : "rb-word"}>
              {w}
            </span>
          ))}
        </span>
      </p>
      <span className="rb-bar" aria-hidden data-on={showBar}>
        <span key={showBar ? `on-${text}` : "off"} style={{ animationDuration: `${estMs}ms` }} />
      </span>
    </div>
  );
}

/**
 * After a save: her coin drops into the group's box and her savings count up to the new total (under 600 ms).
 * With reduced motion the number is simply the new total. aria-live carries the words, not the motion.
 */
export function SavedFlash({ name, from, to, flashKey }: { name: { hi: string; en: string }; from: number; to: number; flashKey: number }) {
  const numRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = numRef.current;
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || from === to) {
      el.textContent = `₹${formatIndian(to)}`;
      return;
    }
    const DUR = 560;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = (now - t0) / DUR;
      el.textContent = `₹${formatIndian(countValue(from, to, t))}`;
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [from, to, flashKey]);

  return (
    <div className="saved-flash" key={flashKey} role="status" aria-live="polite">
      <span className="saved-box" aria-hidden>
        <span className="saved-coin">
          <CoinIcon size={22} />
        </span>
        <BoxIcon size={44} />
      </span>
      <span className="saved-text">
        <Bi hi={<>{name.hi}: कुल बचत</>} en={<>{name.en}: total savings</>} />
        <span ref={numRef} className="saved-num tabular-nums">
          ₹{formatIndian(from)}
        </span>
      </span>
    </div>
  );
}
