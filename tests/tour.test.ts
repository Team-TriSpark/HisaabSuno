import { describe, expect, it } from "vitest";
import { filterSteps, padRect, placeCard, readFlag, scrollDelta, SEEN, soundOn, SOUND_KEY, writeFlag, type FlagStore, type Rect } from "@/lib/client/tour";
import { HOME_STEPS, MEETING_STEPS } from "@/lib/client/tour-steps";
import { langChipLabel, LANG_NAME } from "@/lib/lang-names";

const PHONE = { width: 360, height: 640 };
const DESK = { width: 1280, height: 800 };
const CARD = { width: 344, height: 220 };

const overlaps = (a: Rect, b: Rect) =>
  a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;

function onScreen(pos: { top: number; left: number }, card: { width: number; height: number }, vp: { width: number; height: number }, margin = 8) {
  return pos.left >= margin && pos.top >= margin && pos.left + card.width <= vp.width - margin && pos.top + card.height <= vp.height - margin;
}

describe("placeCard", () => {
  it("puts the card below a target near the top of a 360 px phone, on screen and clear of it", () => {
    const t = { top: 80, left: 16, width: 328, height: 120 };
    const p = placeCard(t, CARD, PHONE);
    expect(p.placement).toBe("below");
    expect(onScreen(p, CARD, PHONE)).toBe(true);
    expect(overlaps({ ...p, ...CARD }, t)).toBe(false);
  });

  it("puts the card above a target near the bottom", () => {
    const t = { top: 500, left: 16, width: 200, height: 80 };
    const p = placeCard(t, CARD, PHONE);
    expect(p.placement).toBe("above");
    expect(onScreen(p, CARD, PHONE)).toBe(true);
    expect(overlaps({ ...p, ...CARD }, t)).toBe(false);
  });

  it("uses the side on a desktop when a tall target leaves no room above or below", () => {
    const t = { top: 40, left: 100, width: 460, height: 700 };
    const p = placeCard(t, CARD, DESK);
    expect(p.placement).toBe("right");
    expect(onScreen(p, CARD, DESK)).toBe(true);
    expect(overlaps({ ...p, ...CARD }, t)).toBe(false);
  });

  it("uses the left side when the target hugs the right edge", () => {
    const t = { top: 40, left: 820, width: 440, height: 700 };
    const p = placeCard(t, CARD, DESK);
    expect(p.placement).toBe("left");
    expect(overlaps({ ...p, ...CARD }, t)).toBe(false);
  });

  it("clamps horizontally for a tiny target at the screen edge", () => {
    const t = { top: 10, left: 320, width: 32, height: 32 };
    const p = placeCard(t, CARD, PHONE);
    expect(p.placement).toBe("below");
    expect(onScreen(p, CARD, PHONE)).toBe(true);
  });

  it("falls back to the roomier screen edge when nothing fits, and stays on screen", () => {
    const t = { top: 100, left: 8, width: 344, height: 420 };
    const p = placeCard(t, CARD, PHONE);
    expect(p.placement).toBe("edge");
    expect(onScreen(p, CARD, PHONE)).toBe(true);
  });

  it("centres the card when there is no target", () => {
    const p = placeCard(null, CARD, DESK);
    expect(p.placement).toBe("center");
    expect(p.left).toBe((DESK.width - CARD.width) / 2);
  });
});

describe("scrollDelta", () => {
  it("does not scroll when the target and its card already fit", () => {
    expect(scrollDelta({ top: 80, left: 0, width: 300, height: 100 }, CARD, PHONE)).toBe(0);
  });
  it("scrolls a target below the fold up so the card fits under it", () => {
    const t = { top: 1200, left: 0, width: 300, height: 100 };
    const d = scrollDelta(t, CARD, PHONE);
    const moved = { ...t, top: t.top - d };
    expect(moved.top).toBeGreaterThanOrEqual(8);
    expect(placeCard(moved, CARD, PHONE).placement).toBe("below");
  });
  it("brings a too-tall target to the top of the screen", () => {
    const t = { top: 900, left: 0, width: 300, height: 600 };
    expect(scrollDelta(t, CARD, PHONE)).toBe(900 - 8);
  });
  it("padRect grows each side", () => {
    expect(padRect({ top: 10, left: 10, width: 20, height: 20 }, 6)).toEqual({ top: 4, left: 4, width: 32, height: 32 });
  });
});

describe("steps", () => {
  it("filterSteps keeps only steps whose target is shown, in order", () => {
    const shown = new Set(["h-start", "h-tiles", "lang"]);
    expect(filterSteps(HOME_STEPS, (t) => shown.has(t)).map((s) => s.target)).toEqual(["h-start", "h-tiles", "lang"]);
    expect(filterSteps(HOME_STEPS, () => false)).toEqual([]);
  });
  it("every step has a unique target and both languages", () => {
    for (const list of [HOME_STEPS, MEETING_STEPS]) {
      expect(new Set(list.map((s) => s.target)).size).toBe(list.length);
      for (const s of list) {
        expect(s.hi && s.en && s.title.hi && s.title.en).toBeTruthy();
        expect(/[ऀ-ॿ]/.test(s.hi)).toBe(true);
      }
    }
  });
});

describe("flags", () => {
  const mem = (): FlagStore & { m: Map<string, string> } => {
    const m = new Map<string, string>();
    return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
  };
  it("seen flags round-trip and default to not seen", () => {
    const s = mem();
    expect(readFlag(s, SEEN.meetingTour)).toBe(false);
    writeFlag(s, SEEN.meetingTour);
    expect(readFlag(s, SEEN.meetingTour)).toBe(true);
    expect(readFlag(s, SEEN.homeTour)).toBe(false);
  });
  it("blocked storage never throws", () => {
    const bad: FlagStore = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readFlag(bad, SEEN.intro)).toBe(false);
    expect(() => writeFlag(bad, SEEN.intro)).not.toThrow();
    expect(soundOn(bad)).toBe(true);
  });
  it("sound is on unless switched off", () => {
    const s = mem();
    expect(soundOn(s)).toBe(true);
    s.setItem(SOUND_KEY, "0");
    expect(soundOn(s)).toBe(false);
  });
});

describe("language chip", () => {
  it("names each language in its own script and hides Hindi", () => {
    expect(langChipLabel("hi")).toBeNull();
    expect(langChipLabel("mr")).toBe("मराठी");
    expect(langChipLabel("bn")).toBe("বাংলা");
    expect(langChipLabel("kn")).toBe("ಕನ್ನಡ");
    expect(langChipLabel("en")).toBe("English");
    expect(LANG_NAME.hi).toBe("हिंदी");
  });
});
