"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bi } from "@/components/Bi";
import { useSoundPref, useSpeaker } from "@/components/hooks";
import { SpeakerIcon, StopIcon } from "@/components/Icons";
import { filterSteps, padRect, placeCard, readFlag, scrollDelta, SEEN, writeFlag, type CardPos, type Rect, type TourStep } from "@/lib/client/tour";
import { TOURS, type TourName } from "@/lib/client/tour-steps";

const PAD = 6;
const GAP = 12;
const MARGIN = 8;
const SEEN_KEY: Record<TourName, string> = { home: SEEN.homeTour, meeting: SEEN.meetingTour };
/** window event that starts a tour by name: window.dispatchEvent(new CustomEvent("hs:tour", { detail: "home" })) */
export const TOUR_EVENT = "hs:tour";

const storage = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/** The first element marked data-tour="name" that is rendered and visible. */
function findTarget(name: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none") continue;
    if (el.closest("[hidden],[inert]")) continue;
    return el;
  }
  return null;
}

const viewport = () => ({ width: document.documentElement.clientWidth, height: window.innerHeight });
const toRect = (r: DOMRect): Rect => ({ top: r.top, left: r.left, width: r.width, height: r.height });

/**
 * Coach marks: dims the page, rings one element at a time and explains it in a small card (Hindi + English).
 * Next / Back / Skip, Esc skips, arrow keys step. Steps whose target is missing are left out.
 * `auto` starts it once on first visit (until finished or skipped); any tour also starts on the hs:tour event.
 */
export function Tour({ name, auto = false }: { name: TourName; auto?: boolean }) {
  const [steps, setSteps] = useState<TourStep[] | null>(null);
  const [i, setI] = useState(0);
  const [spot, setSpot] = useState<Rect | null>(null);
  const [pos, setPos] = useState<CardPos | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const returnFocus = useRef<Element | null>(null);
  const { speak, stop, speaking } = useSpeaker();
  const [sound] = useSoundPref();

  const start = useCallback(() => {
    const list = filterSteps(TOURS[name], (t) => findTarget(t) !== null);
    if (!list.length) return;
    returnFocus.current = document.activeElement;
    setI(0);
    setPos(null);
    setSteps(list);
  }, [name]);

  const finish = useCallback(() => {
    stop();
    writeFlag(storage(), SEEN_KEY[name]);
    setSteps(null);
    setSpot(null);
    setPos(null);
    const back = returnFocus.current;
    if (back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true });
    // stop() is a fresh closure each render; name is the only real input
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);

  // start on first visit (auto) and whenever asked by event
  useEffect(() => {
    const onEvent = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (!d || d === name) start();
    };
    window.addEventListener(TOUR_EVENT, onEvent);
    let t: number | undefined;
    if (auto && !readFlag(storage(), SEEN_KEY[name])) t = window.setTimeout(start, 500);
    return () => {
      window.removeEventListener(TOUR_EVENT, onEvent);
      window.clearTimeout(t);
    };
  }, [auto, name, start]);

  // measure the ring and the card; runs on scroll, resize and size changes while the tour is open
  const layout = useCallback(() => {
    const card = cardRef.current;
    if (!card) return;
    const el = targetRef.current;
    const vp = viewport();
    const size = { width: card.offsetWidth, height: card.offsetHeight };
    const r = el && el.isConnected ? padRect(toRect(el.getBoundingClientRect()), PAD) : null;
    setSpot(r);
    setPos(placeCard(r, size, vp, GAP, MARGIN));
  }, []);

  // each step: find the target, bring it (and room for the card) into view, focus the card
  const step = steps?.[i];
  useEffect(() => {
    if (!step) return;
    const el = findTarget(step.target);
    targetRef.current = el;
    const card = cardRef.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (el) {
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
      const size = card ? { width: card.offsetWidth, height: card.offsetHeight } : { width: 340, height: 240 };
      const d = scrollDelta(padRect(toRect(el.getBoundingClientRect()), PAD), size, viewport(), GAP, MARGIN);
      if (d) window.scrollBy({ top: d, behavior: reduce ? "auto" : "smooth" });
    }
    const raf = requestAnimationFrame(layout);
    card?.focus({ preventScroll: true });
    return () => cancelAnimationFrame(raf);
  }, [step, layout]);

  // Esc skips, wherever focus is
  useEffect(() => {
    if (!steps) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      finish();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [steps, finish]);

  useEffect(() => {
    if (!steps) return;
    let raf = 0;
    const onMove = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(layout);
    };
    window.addEventListener("scroll", onMove, { capture: true, passive: true });
    window.addEventListener("resize", onMove);
    const ro = new ResizeObserver(onMove);
    if (cardRef.current) ro.observe(cardRef.current);
    document.querySelectorAll("[data-tour]").forEach((el) => ro.observe(el));
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onMove, { capture: true });
      window.removeEventListener("resize", onMove);
      ro.disconnect();
    };
  }, [steps, layout]);

  if (!steps || !step) return null;
  const last = i === steps.length - 1;

  const go = (n: number) => {
    stop();
    setI(n);
    if (sound) void speak(steps[n].hi, steps[n].en);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") {
      if (!last) go(i + 1);
    } else if (e.key === "ArrowLeft") {
      if (i > 0) go(i - 1);
    } else if (e.key === "Tab") {
      // keep focus inside the card
      const f = cardRef.current?.querySelectorAll<HTMLElement>("button:not([disabled])");
      if (!f?.length) return;
      const first = f[0];
      const end = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === cardRef.current)) {
        e.preventDefault();
        end.focus();
      } else if (!e.shiftKey && document.activeElement === end) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  return (
    <div className="tour" onKeyDown={onKeyDown}>
      {/* swallows taps on the dimmed page; the card is the only thing to press */}
      <div className="tour-block" aria-hidden onClick={() => cardRef.current?.focus()} />
      {spot ? (
        <div className="tour-spot" aria-hidden style={{ top: spot.top, left: spot.left, width: spot.width, height: spot.height }} />
      ) : (
        <div className="tour-dim" aria-hidden />
      )}
      <div
        ref={cardRef}
        className="tour-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-text"
        tabIndex={-1}
        data-ready={pos ? "true" : "false"}
        data-placement={pos?.placement}
        style={pos ? { top: pos.top, left: pos.left } : undefined}
      >
        <div className="tour-head">
          <span className="tour-count tabular-nums" aria-label={`चरण ${i + 1} / ${steps.length}, step ${i + 1} of ${steps.length}`}>
            {i + 1} / {steps.length}
          </span>
          <button type="button" className="tour-skip" onClick={finish}>
            <Bi hi="छोड़ें" en="Skip" />
          </button>
        </div>
        <div className="tour-step" key={i} aria-live="polite">
          <h2 id="tour-title" className="tour-title">
            <Bi hi={step.title.hi} en={step.title.en} />
          </h2>
          <p id="tour-text" className="tour-text">
            <Bi hi={step.hi} en={step.en} />
          </p>
        </div>
        <div className="tour-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => (speaking ? stop() : void speak(step.hi, step.en))}
          >
            {speaking ? <StopIcon size={18} /> : <SpeakerIcon size={18} />}
            {speaking ? <Bi hi="रोकें" en="Stop" /> : <Bi hi="सुनिए" en="Listen" />}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => go(i - 1)} disabled={i === 0}>
            <Bi hi="पीछे" en="Back" />
          </button>
          <button type="button" className="btn btn-primary on-dark" onClick={() => (last ? finish() : go(i + 1))}>
            {last ? <Bi hi="हो गया" en="Done" /> : <Bi hi="आगे" en="Next" />}
          </button>
        </div>
      </div>
    </div>
  );
}
