"use client";

import { useCallback, useEffect, useState } from "react";
import { Bi } from "@/components/Bi";
import { useSay } from "@/components/hooks";
import { SpeakerIcon, StopIcon, WarnIcon } from "@/components/Icons";
import { onSpeechStopped, stopAllSpeech } from "@/lib/voice/speech-bus";
import { failKind, StateNote, type NoteKind } from "@/components/StateNote";
import { api, type Score } from "@/lib/client/api";
import { GRADE_WORD, PART_LABEL, partTone, scoreSpeech } from "@/lib/client/view";

/**
 * Bank-ready score (NRLM Panchsutra): the grade as a stamp, five bars in plain words, the one thing to fix,
 * and "सुनाओ" to hear it. Bars fill from zero to their score once, on arrival (transform only).
 */
export function ScoreScreen() {
  const [s, setS] = useState<Score | null>(null);
  const [fail, setFail] = useState<NoteKind | null>(null);
  const [speaking, setSpeaking] = useState(false);
  // Stop (here, on the Stop bar, or a language switch) ends it even if the engine never reports back
  useEffect(() => onSpeechStopped(() => setSpeaking(false)), []);
  const { say } = useSay();

  const load = useCallback(async () => {
    setFail(null);
    const r = await api.score();
    if (r.ok) setS(r.data);
    else setFail(failKind(r));
  }, []);

  useEffect(() => {
    let alive = true;
    void api.score().then((r) => {
      if (!alive) return;
      if (r.ok) setS(r.data);
      else setFail(failKind(r));
    });
    return () => {
      alive = false;
    };
  }, []);

  if (fail) {
    return fail === "soon" ? (
      <StateNote kind="soon" hi="बैंक-तैयार स्कोर जल्द आ रहा है। मीटिंग और पासबुक पूरी चलती हैं।" en="The bank-ready score is coming soon. Meetings and passbooks work fully." />
    ) : (
      <StateNote kind={fail} onRetry={load} />
    );
  }
  if (!s) return <StateNote kind="loading" />;
  if (s.meetingsCounted === 0) {
    return <StateNote kind="empty" hi="स्कोर के लिए पहले कुछ मीटिंगें पूरी कीजिए।" en="Close a few meetings first; the score is built from them." />;
  }

  async function listen() {
    setSpeaking(true);
    await say(scoreSpeech(s!, "hi"), scoreSpeech(s!, "en"));
    setSpeaking(false);
  }

  return (
    <div className="page-cols">
      <div className="page-main">
        <section className="score-head" aria-label="Grade">
          <span className="grade-stamp" data-grade={s.grade} aria-label={`Grade ${s.grade}`}>
            {s.grade}
          </span>
          <div className="min-w-0">
            <p className="score-total tabular-nums">
              {s.total}
              <span className="score-of">/100</span>
            </p>
            <p className="score-word">
              <Bi hi={GRADE_WORD[s.grade].hi} en={GRADE_WORD[s.grade].en} />
            </p>
            <p className="book-note">
              <Bi hi={`पिछली ${s.meetingsCounted} मीटिंगों से`} en={`From the last ${s.meetingsCounted} meetings`} />
            </p>
          </div>
        </section>

        <section className="fix" aria-label="One thing to fix">
          <WarnIcon size={24} />
          <div>
            <h2 className="!text-lg">
              <Bi hi="सबसे पहले यह सुधारें" en="Fix this first" />
            </h2>
            <p className="fix-text">
              <Bi hi={s.fix.hi} en={s.fix.en} />
            </p>
          </div>
        </section>

        <button type="button" onClick={speaking ? stopAllSpeech : listen} className="btn btn-primary on-dark w-full !min-h-16 text-lg" aria-live="polite">
          {speaking ? <StopIcon /> : <SpeakerIcon />} {speaking ? <Bi hi="रोकें" en="Stop" /> : <Bi hi="सुनाओ" en="Listen" />}
        </button>
      </div>

      <section className="page-side" aria-label="Five measures">
        <h2 className="!text-lg">
          <Bi hi="पाँच बातें (पंचसूत्र)" en="The five measures (Panchsutra)" />
        </h2>
        <ul className="bars">
          {s.parts.map((p, i) => {
            const tone = partTone(p.score, p.max);
            return (
              <li key={p.key} className="bar-row" data-tone={tone}>
                <div className="bar-top">
                  <Bi hi={PART_LABEL[p.key]?.hi ?? p.key} en={PART_LABEL[p.key]?.en ?? p.key} className="bar-label" />
                  <span className="bar-score tabular-nums">
                    {p.score}/{p.max}
                  </span>
                </div>
                <span className="bar-track" role="meter" aria-valuemin={0} aria-valuemax={p.max} aria-valuenow={p.score} aria-label={PART_LABEL[p.key]?.en ?? p.key}>
                  <span className="bar-fill" style={{ transform: `scaleX(${p.max ? p.score / p.max : 0})`, animationDelay: `${i * 70}ms` }} />
                </span>
                {p.detail && <p className="bar-detail">{p.detailHi ? <Bi hi={p.detailHi} en={p.detail} /> : p.detail}</p>}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
