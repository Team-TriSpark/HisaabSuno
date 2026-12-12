/**
 * Coach-mark tour: pure helpers (no DOM). The component (src/components/Tour.tsx) measures the page and calls these;
 * the tests cover them at 360 px and desktop sizes.
 */

export interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}
export interface Size {
  width: number;
  height: number;
}
export type Placement = "below" | "above" | "right" | "left" | "edge" | "center";
export interface CardPos {
  top: number;
  left: number;
  placement: Placement;
}

export interface TourStep {
  /** value of the data-tour="..." attribute on the element to highlight */
  target: string;
  title: { hi: string; en: string };
  hi: string;
  en: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));

/** Grow a rect by `pad` on every side (the spotlight ring sits just outside the element). */
export function padRect(r: Rect, pad: number): Rect {
  return { top: r.top - pad, left: r.left - pad, width: r.width + 2 * pad, height: r.height + 2 * pad };
}

/**
 * Where the step card goes so it never covers the target and stays on screen.
 * Order: below, above, right, left (wide screens). When none fits (a tall target on a small phone) the card sits on
 * the screen edge with more free room ("edge"), which keeps the overlap as small as it can be.
 * With no target, the card is centred.
 */
export function placeCard(target: Rect | null, card: Size, vp: Size, gap = 12, margin = 8): CardPos {
  const maxLeft = vp.width - card.width - margin;
  const maxTop = vp.height - card.height - margin;
  if (!target) {
    return { top: clamp((vp.height - card.height) / 2, margin, maxTop), left: clamp((vp.width - card.width) / 2, margin, maxLeft), placement: "center" };
  }
  const bottom = target.top + target.height;
  const right = target.left + target.width;
  const hCentre = clamp(target.left + target.width / 2 - card.width / 2, margin, maxLeft);
  const vCentre = clamp(target.top + target.height / 2 - card.height / 2, margin, maxTop);
  const below = vp.height - bottom - gap - margin;
  const above = target.top - gap - margin;
  if (below >= card.height) return { top: bottom + gap, left: hCentre, placement: "below" };
  if (above >= card.height) return { top: target.top - gap - card.height, left: hCentre, placement: "above" };
  if (vp.width - right - gap - margin >= card.width) return { top: vCentre, left: right + gap, placement: "right" };
  if (target.left - gap - margin >= card.width) return { top: vCentre, left: target.left - gap - card.width, placement: "left" };
  const top = below >= above ? maxTop : margin;
  return { top: clamp(top, margin, maxTop), left: hCentre, placement: "edge" };
}

/**
 * How far to scroll the page (positive = down) so the target and its card both fit.
 * 0 when the target is already fully on screen with room for the card. Otherwise the target is placed so the card fits
 * under it; a target too tall for that goes to the top of the screen.
 */
export function scrollDelta(target: Rect, card: Size, vp: Size, gap = 12, margin = 8): number {
  const onScreen = target.top >= margin && target.top + target.height <= vp.height - margin;
  if (onScreen) {
    const p = placeCard(target, card, vp, gap, margin).placement;
    if (p !== "edge") return 0;
  }
  const need = target.height + gap + card.height + 2 * margin;
  const desiredTop = need <= vp.height ? Math.max(margin, (vp.height - need) / 2 + margin) : margin;
  return Math.round(target.top - desiredTop);
}

/** Keep the steps whose target is on the page and visible, in order. */
export function filterSteps<T extends { target: string }>(steps: readonly T[], isShown: (target: string) => boolean): T[] {
  return steps.filter((s) => isShown(s.target));
}

/** Minimal storage surface (localStorage in the app, a map in tests). */
export interface FlagStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

/** Seen flags: "1" once the intro or a tour was finished or skipped. Storage errors count as not seen. */
export const SEEN = {
  intro: "hs_intro_v1",
  homeTour: "hs_tour_home_v1",
  meetingTour: "hs_tour_meeting_v1",
} as const;
/** "0" when she turned the spoken help off. */
export const SOUND_KEY = "hs_sound";

export function readFlag(store: FlagStore | null | undefined, key: string): boolean {
  try {
    return store?.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function writeFlag(store: FlagStore | null | undefined, key: string, on = true): void {
  try {
    store?.setItem(key, on ? "1" : "0");
  } catch {
    /* storage blocked: the tour simply shows again next time */
  }
}

/** Spoken help is on unless she switched it off. */
export function soundOn(store: FlagStore | null | undefined): boolean {
  try {
    return store?.getItem(SOUND_KEY) !== "0";
  } catch {
    return true;
  }
}
