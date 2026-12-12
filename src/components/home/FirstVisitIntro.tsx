"use client";

import { useEffect, useRef, useState } from "react";
import { Bi } from "@/components/Bi";
import { useSoundPref, useSpeaker } from "@/components/hooks";
import { BoxIcon, GroupIcon, MicIcon, SpeakerIcon, SpeakerOffIcon, StopIcon } from "@/components/Icons";
import { LangSwitch } from "@/components/LangSwitch";
import { TOUR_EVENT } from "@/components/Tour";
import { readFlag, SEEN, writeFlag } from "@/lib/client/tour";

const storage = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/**
 * A one-time, three-step spoken intro for a first visitor, with the language choice at the top (हिंदी / English
 * flips the whole screen and the voice). Browsers only allow speech after a tap, so a step speaks when she taps
 * "सुनिए" or "आगे" (unless she turned the sound off); "रोकें" stops it at once. The last step opens the home-page
 * tour. Skippable at every step; remembered in localStorage; reopened from the home page's "कैसे चलाएँ?" link.
 */
export function FirstVisitIntro({ memberCount }: { memberCount: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const { speak, stop, speaking } = useSpeaker();
  const [sound, setSound] = useSoundPref();

  const steps = [
    {
      icon: <GroupIcon size={44} />,
      hi: `यह डेमो समूह है: ${memberCount} नमूना सदस्य, नमूना बचत और लोन। यह कॉपी सिर्फ़ आपकी है, कभी भी रीसेट करें।`,
      en: `This is a demo group: ${memberCount} sample members with sample savings and loans. This copy is yours alone; reset it any time.`,
    },
    {
      icon: <MicIcon size={44} />,
      hi: "मीटिंग शुरू करें दबाइए। हर सदस्य की बारी पर बड़ा माइक दबाकर बोलिए।",
      en: "Tap Start meeting. On each member's turn, tap the big mic and speak.",
    },
    {
      icon: <BoxIcon size={44} />,
      hi: "बोलिए: सौ बचत, पाँच सौ किस्त। ऐप सदस्य की भाषा में पढ़कर सुनाएगा। सही हो तो हाँ बोलिए।",
      en: "Say: 100 savings, 500 instalment. The app reads it back in her language. If it is right, say yes.",
    },
  ];

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!readFlag(storage(), SEEN.intro) && !d.open) d.showModal();
    const reopen = () => {
      if (!d.open) d.showModal();
    };
    window.addEventListener("hs:intro", reopen);
    return () => window.removeEventListener("hs:intro", reopen);
  }, []);

  function close(thenTour = false) {
    stop();
    writeFlag(storage(), SEEN.intro);
    ref.current?.close();
    setStep(0);
    // after the dialog has left the top layer, so the tour can focus its card
    if (thenTour) window.setTimeout(() => window.dispatchEvent(new CustomEvent(TOUR_EVENT, { detail: "home" })), 50);
  }

  function goTo(n: number) {
    stop();
    setStep(n);
    if (sound) void speak(steps[n].hi, steps[n].en);
  }

  const s = steps[step];
  const last = step === steps.length - 1;

  return (
    <dialog ref={ref} className="intro" aria-labelledby="intro-title" onCancel={() => close()}>
      <div className="intro-body">
        <div className="intro-head">
          <h2 id="intro-title">
            <Bi hi="हिसाब सुनो कैसे चलाएँ" en="How HisaabSuno works" />
          </h2>
          <button type="button" className="mtg-textlink" onClick={() => close()}>
            <Bi hi="छोड़ें" en="Skip" />
          </button>
        </div>
        <div className="intro-prefs">
          <LangSwitch
            full
            onPick={() => {
              // the words switch at once; the voice follows in the new language if she wants sound
              stop();
              if (sound) void speak(s.hi, s.en);
            }}
          />
          <button
            type="button"
            className="intro-sound"
            onClick={() => {
              if (sound) stop();
              setSound(!sound);
            }}
          >
            {sound ? <SpeakerIcon size={20} /> : <SpeakerOffIcon size={20} />}
            {sound ? <Bi hi="आवाज़ चालू" en="Sound on" /> : <Bi hi="आवाज़ बंद" en="Sound off" />}
          </button>
        </div>
        <ol className="intro-dots" aria-label={`Step ${step + 1} of ${steps.length}`}>
          {steps.map((_, i) => (
            <li key={i} data-on={i <= step} />
          ))}
        </ol>
        <div className="intro-step" key={step}>
          <span className="intro-icon">{s.icon}</span>
          <p className="intro-text" aria-live="polite">
            <Bi hi={s.hi} en={s.en} />
          </p>
        </div>
        <div className="intro-actions">
          <button type="button" className="btn btn-ghost" onClick={() => (speaking ? stop() : void speak(s.hi, s.en))}>
            {speaking ? <StopIcon /> : <SpeakerIcon />} {speaking ? <Bi hi="रोकें" en="Stop" /> : <Bi hi="सुनिए" en="Listen" />}
          </button>
          {last ? (
            <button type="button" className="btn btn-primary on-dark" onClick={() => close(true)}>
              <Bi hi="ऐप देखें" en="App tour" />
            </button>
          ) : (
            <button type="button" className="btn btn-primary on-dark" onClick={() => goTo(step + 1)}>
              <Bi hi="आगे" en="Next" />
            </button>
          )}
        </div>
        <div className="intro-foot">
          {step > 0 && (
            <button type="button" className="mtg-textlink" onClick={() => goTo(step - 1)}>
              <Bi hi="पीछे" en="Back" />
            </button>
          )}
          {last ? (
            <button type="button" className="mtg-textlink" onClick={() => close()}>
              <Bi hi="बस, शुरू करें" en="Skip the tour, start" />
            </button>
          ) : (
            <button type="button" className="mtg-textlink" onClick={() => close(true)}>
              <Bi hi="सीधे ऐप देखें" en="Go to the app tour" />
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}

/** "कैसे चलाएँ?": reopens the intro (and from there the tour). */
export function IntroLink() {
  return (
    <button type="button" className="mtg-textlink" data-tour="h-help" onClick={() => window.dispatchEvent(new Event("hs:intro"))}>
      <Bi hi="कैसे चलाएँ?" en="How it works" />
    </button>
  );
}
