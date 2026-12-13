"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Bi } from "@/components/Bi";
import { useSay, useUiEn } from "@/components/hooks";
import { PrintIcon, RegisterIcon, SpeakerIcon, StopIcon } from "@/components/Icons";
import { failKind, StateNote, type NoteKind } from "@/components/StateNote";
import { api, type Minutes } from "@/lib/client/api";
import { onSpeechStopped, stopAllSpeech } from "@/lib/voice/speech-bus";

/**
 * Meeting minutes (कार्यवाही), generated from the meeting's data by the server (no AI): read on screen, printed
 * for the book, or listened to line by line. Follows the हिं/EN switch.
 */
export function MinutesScreen({ meetingId, groupName, date }: { meetingId: number; groupName: string; date: string }) {
  const en = useUiEn();
  const lang = en ? "en" : "hi";
  const [m, setM] = useState<{ lang: string; data: Minutes } | null>(null);
  const [fail, setFail] = useState<{ lang: string; kind: NoteKind } | null>(null);
  const [line, setLine] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const { say, stop } = useSay();
  // one read-aloud loop at a time: bumped by a new Listen, by Stop (speech bus), and on leaving the page
  const loopRef = useRef(0);
  useEffect(() => {
    const off = onSpeechStopped(() => {
      loopRef.current++;
      setLine(null);
    });
    return () => {
      off();
      // eslint-disable-next-line react-hooks/exhaustive-deps
      loopRef.current++;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    void api.minutes(meetingId, lang).then((r) => {
      if (!alive) return;
      if (r.ok) setM({ lang, data: r.data });
      else setFail({ lang, kind: failKind(r) });
    });
    return () => {
      alive = false;
    };
  }, [meetingId, lang, tick]);

  const current = m?.lang === lang ? m.data : null;
  const failed = fail?.lang === lang && !current ? fail.kind : null;

  if (failed) {
    return failed === "soon" ? (
      <>
        <StateNote kind="soon" back={false} hi="कार्यवाही (मिनट्स) जल्द आ रही है। तब तक रजिस्टर छापिए।" en="Minutes are coming soon. Print the register meanwhile." />
        <Link href={`/meetings/${meetingId}/register`} className="btn btn-primary on-dark w-full !min-h-16">
          <RegisterIcon size={24} /> <Bi hi="रजिस्टर देखें" en="Open the register" />
        </Link>
      </>
    ) : (
      <StateNote kind={failed} onRetry={() => setTick((t) => t + 1)} />
    );
  }
  if (!current) return <StateNote kind="loading" />;
  const lines = current.lines.length ? current.lines : current.text.split(/\n+/).filter(Boolean);

  async function listen() {
    const mine = ++loopRef.current; // a second tap replaces the first loop
    stop();
    for (let i = 0; i < lines.length; i++) {
      if (mine !== loopRef.current) return;
      setLine(i);
      await say(lines[i], lines[i]);
    }
    if (mine === loopRef.current) setLine(null);
  }

  return (
    <article className="minutes print-sheet">
      <header className="sheet-head">
        <div>
          <h2 className="book-title">{groupName}</h2>
          <Bi hi="बैठक की कार्यवाही" en="Minutes of the meeting" className="book-sub" />
        </div>
        <p className="sheet-date">
          <Bi hi={<>दिनांक <b>{date}</b></>} en={<>Date <b>{date}</b></>} />
        </p>
      </header>
      <ol className="minutes-lines" lang={lang}>
        {lines.map((l, i) => (
          <li key={i} data-now={line === i}>
            {l}
          </li>
        ))}
      </ol>
      <div className="sheet-sign">
        <div>
          <Bi hi="अध्यक्ष" en="President" />
        </div>
        <div>
          <Bi hi="सचिव" en="Secretary" />
        </div>
        <div>
          <Bi hi="कोषाध्यक्ष" en="Treasurer" />
        </div>
      </div>
      <div className="row-actions no-print mt-6">
        <button type="button" className="btn btn-primary on-dark" onClick={() => (line !== null ? stopAllSpeech() : void listen())} aria-live="polite">
          {line !== null ? <StopIcon /> : <SpeakerIcon />} {line !== null ? <Bi hi="रोकें" en="Stop" /> : <Bi hi="सुनाओ" en="Listen" />}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
          <PrintIcon /> <Bi hi="प्रिंट करें" en="Print" />
        </button>
      </div>
    </article>
  );
}
