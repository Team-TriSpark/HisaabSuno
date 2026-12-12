"use client";

import { useEffect, useRef, useState } from "react";
import { Bi } from "@/components/Bi";
import { useSay } from "@/components/hooks";
import { BoxIcon, CheckIcon, GroupIcon, MicIcon, SpeakerIcon } from "@/components/Icons";

const KEY = "hs_intro_v1";

/**
 * A one-time, three-step spoken intro for a first visitor. Browsers only allow speech after a tap, so each step
 * speaks when she taps "सुनिए" or "आगे". Skippable at every step; remembered in localStorage; reopened from the
 * home page's "कैसे चलाएँ" link.
 */
export function FirstVisitIntro({ memberCount }: { memberCount: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const { say, stop } = useSay();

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
      hi: "बोलिए: सौ बचत, पाँच सौ किस्त। ऐप पढ़कर सुनाएगा। सही हो तो हाँ बोलिए।",
      en: "Say: 100 savings, 500 instalment. The app reads it back. If it is right, say yes.",
    },
  ];

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    let seen = true;
    try {
      seen = localStorage.getItem(KEY) === "1";
    } catch {
      /* storage blocked: show it, it can still be skipped */
      seen = false;
    }
    if (!seen && !d.open) d.showModal();
    const reopen = () => {
      if (!d.open) d.showModal();
    };
    window.addEventListener("hs:intro", reopen);
    return () => window.removeEventListener("hs:intro", reopen);
  }, []);

  function close() {
    stop();
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* fine */
    }
    ref.current?.close();
    setStep(0);
  }

  const s = steps[step];
  const last = step === steps.length - 1;

  return (
    <dialog ref={ref} className="intro" aria-labelledby="intro-title" onCancel={close}>
      <div className="intro-body">
        <div className="intro-head">
          <h2 id="intro-title">
            <Bi hi="हिसाब सुनो कैसे चलाएँ" en="How HisaabSuno works" />
          </h2>
          <button type="button" className="mtg-textlink" onClick={close}>
            <Bi hi="छोड़ें" en="Skip" />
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
          <button type="button" className="btn btn-ghost" onClick={() => void say(s.hi, s.en)}>
            <SpeakerIcon /> <Bi hi="सुनिए" en="Listen" />
          </button>
          {last ? (
            <button type="button" className="btn btn-primary on-dark" onClick={close}>
              <CheckIcon /> <Bi hi="समझ गई, चलिए" en="Got it" />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary on-dark"
              onClick={() => {
                const n = step + 1;
                setStep(n);
                stop();
                void say(steps[n].hi, steps[n].en);
              }}
            >
              <Bi hi="आगे" en="Next" /> <span aria-hidden>→</span>
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}

/** "कैसे चलाएँ?": reopens the intro. */
export function IntroLink() {
  return (
    <button type="button" className="mtg-textlink" onClick={() => window.dispatchEvent(new Event("hs:intro"))}>
      <Bi hi="कैसे चलाएँ?" en="How it works" />
    </button>
  );
}
