"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bi } from "./Bi";
import styles from "./PhoneDemo.module.css";
import { api } from "@/lib/client/api";
import { backspace, callScript, dialDigit, inCallKey, type PhoneMember, type SpeechPart } from "@/lib/phonecall";
import { onSpeechStopped, stopAllSpeech } from "@/lib/voice/speech-bus";
import { useVoice } from "@/lib/voice/useVoice";

type Phase = "idle" | "ringing" | "incall" | "ended";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];

/** Simulated keypad phone. Speaks through the app's normal voice output, so the one Stop bar stops it too. */
export function PhoneDemo() {
  const { voice } = useVoice();
  const [members, setMembers] = useState<PhoneMember[] | null>(null);
  const [digits, setDigits] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [line, setLine] = useState<{ hi: string; en: string } | null>(null);
  // bumped on every call or hang-up so a stale script stops speaking
  const callId = useRef(0);
  const parts = useRef<SpeechPart[]>([]);

  useEffect(() => {
    let live = true;
    void api.group().then((r) => {
      if (live && r.ok) setMembers(r.data.members as PhoneMember[]);
    });
    return () => {
      live = false;
    };
  }, []);

  const hangUp = useCallback(() => {
    callId.current++;
    stopAllSpeech();
    setPhase("ended");
    setLine({ hi: "कॉल खत्म", en: "Call ended" });
  }, []);

  // Stop on the bar ends the call's speech; the call stays up so 1 can repeat it
  useEffect(() => onSpeechStopped(() => callId.current++), []);
  useEffect(() => () => { callId.current++; stopAllSpeech(); }, []);

  async function speakAll(list: SpeechPart[]) {
    const mine = ++callId.current;
    for (const p of list) {
      if (mine !== callId.current) return;
      try {
        await voice.current.output.speak(p.text, p.lang);
      } catch {
        /* the status line says what was meant */
      }
    }
  }

  async function dial() {
    if (!members || !digits) return;
    const script = callScript(members, digits);
    parts.current = script.parts;
    setPhase("ringing");
    setLine({ hi: "कॉल लग रही है…", en: "Calling…" });
    await new Promise((r) => setTimeout(r, 700));
    if (!script.found) {
      setPhase("incall");
      setLine({ hi: "नंबर नहीं मिला", en: "Number not found" });
      await speakAll(script.parts);
      setPhase("ended");
      return;
    }
    setPhase("incall");
    setLine({ hi: "बात हो रही है: 1 दोबारा, 9 फोन रखें", en: "On call: 1 repeat, 9 hang up" });
    await speakAll(script.parts);
  }

  function press(k: string) {
    if (phase === "incall") {
      const a = inCallKey(k);
      if (a === "repeat") void speakAll(parts.current);
      else if (a === "hangup") hangUp();
      return;
    }
    if (phase === "ringing") return;
    if (phase === "ended") {
      setPhase("idle");
      setLine(null);
      setDigits(dialDigit("", k));
      return;
    }
    setDigits((d) => dialDigit(d, k));
  }

  const calling = phase === "ringing" || phase === "incall";
  return (
    <>
      <p className={`${styles.note} text-sm font-semibold text-warn`} role="note">
        <Bi
          hi="डेमो: नकली कॉल। असली रोलआउट में कॉल फोन लाइन से आती है और कॉल करने वाले का दर्ज नंबर मिलाया जाता है।"
          en="Demo: simulated call. Simulated. In a real rollout the call comes from a phone line and matches the caller's registered number."
        />
      </p>
      <div className={styles.phone} aria-label="Simulated keypad phone">
        <div className={styles.screen} aria-live="polite">
          <div className={styles.number} aria-label="Number dialled">{digits || "\u00a0"}</div>
          <div className={styles.status}>
            {members === null ? <Bi hi="सदस्य खुल रहे हैं…" en="Loading members…" /> : line ? <Bi hi={line.hi} en={line.en} /> : <Bi hi="अपना क्रमांक डायल करें" en="Dial your roll number" />}
          </div>
        </div>
        <div className={styles.keys}>
          {KEYS.map((k) => (
            <button key={k} type="button" className={styles.key} onClick={() => press(k)} disabled={phase === "ringing"}>
              {k}
              {k === "1" && calling && <span className={styles.label}><Bi hi="दोबारा" en="repeat" /></span>}
              {k === "9" && calling && <span className={styles.label}><Bi hi="रखें" en="hang up" /></span>}
            </button>
          ))}
          <button type="button" className={styles.key} onClick={() => setDigits(backspace)} disabled={calling} aria-label="Delete digit">⌫</button>
          <button type="button" className={`${styles.key} ${styles.call}`} onClick={() => void dial()} disabled={calling || !digits || members === null} aria-label="Call">
            <span aria-hidden="true">✆</span>
          </button>
          <button type="button" className={`${styles.key} ${styles.hang}`} onClick={hangUp} disabled={!calling} aria-label="Hang up">
            <span aria-hidden="true">✕</span>
          </button>
        </div>
      </div>
    </>
  );
}
