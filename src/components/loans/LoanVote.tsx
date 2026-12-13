"use client";

import { useEffect, useRef, useState } from "react";
import { Bi, Rupees } from "@/components/Bi";
import { useSay } from "@/components/hooks";
import { CheckIcon, CrossIcon, LoanIcon, WarnIcon } from "@/components/Icons";
import { MicButton } from "@/components/meeting/MicButton";
import { api, type Loan, type ScheduleRow } from "@/lib/client/api";
import { matchVote } from "@/lib/client/voice-intents";
import { formatIndian } from "@/lib/readback";
import { getUiLang, listenLang } from "@/lib/ui-lang";
import { onSpeechStopped } from "@/lib/voice/speech-bus";

type Line = { hi: string; en: string; tone: "info" | "ok" | "warn" };

/**
 * The group votes on one loan request at a time. The question is read aloud ("रेखा जी ने पाँच हज़ार का लोन माँगा
 * है। मंज़ूर?"), then she answers "मंज़ूर / हाँ / pass" or "नामंज़ूर / नहीं / reject", or taps. An unclear answer
 * is asked again, never guessed. The decision goes to POST /api/loans/[id]/decide.
 */
export function LoanVote({
  requests,
  meetingId,
  onDecided,
}: {
  requests: Loan[];
  meetingId: number | null;
  onDecided: (loan: Loan, schedule?: ScheduleRow[]) => void;
}) {
  const { say, voice } = useSay();
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<Line | null>(null);
  const [heard, setHeard] = useState("");
  const running = useRef(false);
  // bumped when she stops the speech, taps a button, or leaves: the voice flow then gives up instead of opening the mic
  const token = useRef(0);
  useEffect(() => {
    const stop = () => {
      token.current++;
      voice.current.input.abort();
    };
    const off = onSpeechStopped(stop);
    return () => {
      off();
      stop();
    };
  }, [voice]);
  const loan = requests[0];
  if (!loan) return null;

  const q = {
    hi: `${loan.memberName} जी ने ${formatIndian(loan.amount)} रुपये का लोन माँगा है। मंज़ूर?`,
    en: `${loan.memberName} asked for a loan of ${formatIndian(loan.amount)} rupees. Approve?`,
  };
  const qSpeech = {
    hi: `${loan.memberName} जी ने ${loan.amount} रुपये का लोन माँगा है। मंज़ूर?`,
    en: `${loan.memberName} asked for a loan of ${loan.amount} rupees. Approve?`,
  };

  async function decide(decision: "approve" | "reject") {
    if (busy) return;
    token.current++; // a tap while the voice flow runs wins: that flow must not decide too
    voice.current.input.abort();
    setBusy(true);
    const r = await api.decideLoan(loan.id, decision, meetingId);
    setBusy(false);
    if (!r.ok) {
      const l: Line = r.missing
        ? { hi: "लोन वोट जल्द आ रहा है। अभी रजिस्टर में लिख लीजिए।", en: "Loan voting is coming soon. Note it in the register for now.", tone: "warn" }
        : r.offline
          ? { hi: "इंटरनेट नहीं है। वोट इंटरनेट आने पर कीजिए।", en: "No internet. Vote once you are back online.", tone: "warn" }
          : { hi: "वोट सेव नहीं हुआ, फिर दबाइए।", en: `Vote not saved (${r.error}). Tap again.`, tone: "warn" };
      setLine(l);
      await say(l.hi, l.en);
      return;
    }
    const ok: Line =
      decision === "approve"
        ? { hi: `${loan.memberName} जी का लोन मंज़ूर`, en: `${loan.memberName}'s loan approved`, tone: "ok" }
        : { hi: `${loan.memberName} जी का लोन नामंज़ूर`, en: `${loan.memberName}'s loan not approved`, tone: "ok" };
    setLine(ok);
    setHeard("");
    void say(ok.hi, ok.en);
    onDecided(r.data.loan, r.data.schedule);
  }

  async function askByVoice() {
    if (listening) {
      voice.current.input.stop();
      return;
    }
    if (running.current) return;
    running.current = true;
    const tok = ++token.current;
    const loanId = loan.id;
    try {
      setLine({ hi: q.hi, en: q.en, tone: "info" });
      // the brief first: the circle hears her record before it is asked to decide
      await say(loan.brief ? `${loan.brief.speech.hi} ${qSpeech.hi}` : qSpeech.hi, loan.brief ? `${loan.brief.speech.en} ${qSpeech.en}` : qSpeech.en);
      if (tok !== token.current) return;
      setHeard("");
      setListening(true);
      let text = "";
      try {
        text = await voice.current.input.listen({ lang: listenLang(getUiLang()), maxMs: 6000, onInterim: setHeard });
      } catch {
        setLine({ hi: "माइक नहीं चला। नीचे का बटन दबाइए।", en: "Microphone failed. Use the buttons below.", tone: "warn" });
        return;
      } finally {
        setListening(false);
      }
      if (tok !== token.current) return;
      setHeard(text);
      const v = matchVote(text);
      if (!v) {
        setLine({ hi: "साफ़ नहीं सुना। 'मंज़ूर' या 'नामंज़ूर' बोलिए, या बटन दबाइए।", en: "Not clear. Say 'approve' or 'reject', or tap.", tone: "warn" });
        await say("साफ़ नहीं सुना। मंज़ूर या नामंज़ूर बोलिए।", "Not clear. Say approve or reject.");
        return;
      }
      if (loanId !== requests[0]?.id) return; // the list moved on while she was speaking
      await decide(v);
    } finally {
      running.current = false;
    }
  }

  return (
    <section className="vote" aria-label="Loan vote">
      <div className="vote-head">
        <span className="vote-icon">
          <LoanIcon size={28} />
        </span>
        <div className="min-w-0">
          <p className="vote-who">{loan.memberName}</p>
          <p className="vote-amt">
            <Rupees n={loan.amount} />
          </p>
          <p className="book-note">
            <Bi
              hi={`${loan.weeks} हफ्ते, ${loan.ratePctMonth}% महीना ब्याज${loan.weeklyInstalment ? `, हर हफ्ते ₹${formatIndian(loan.weeklyInstalment)}` : ""}`}
              en={`${loan.weeks} weeks, ${loan.ratePctMonth}% a month${loan.weeklyInstalment ? `, ₹${formatIndian(loan.weeklyInstalment)} a week` : ""}`}
            />
          </p>
        </div>
        {requests.length > 1 && (
          <span className="vote-count">
            <Bi hi={`${requests.length} में से 1`} en={`1 of ${requests.length}`} />
          </span>
        )}
      </div>
      {loan.brief && (
        <section className="vote-brief" aria-label="Before you vote">
          <h3 className="vote-brief-h">
            <Bi hi="वोट से पहले सुनिए" en="Before you vote" />
          </h3>
          <ul>
            {loan.brief.lines.map((l, i) => (
              <li key={i} data-warn={l.warn || undefined}>
                {l.warn ? <WarnIcon size={18} /> : <CheckIcon size={18} />}
                <Bi hi={l.hi} en={l.en} />
              </li>
            ))}
          </ul>
          <p className="book-note">
            <Bi hi="यह सिर्फ़ रिकॉर्ड है। फ़ैसला समूह का है।" en="These are facts from the book. The group decides." />
          </p>
        </section>
      )}
      <p className="vote-q">
        <Bi hi="मंज़ूर करें?" en="Approve this loan?" />
      </p>
      <div className="vote-mic">
        <MicButton size="md" listening={listening} busy={false} disabled={busy} onClick={askByVoice} idleLabel={{ hi: "पूछकर बोलिए", en: "Ask and answer by voice" }} />
        <p className="home-voice-heard" aria-live="polite">
          {heard ? `“${heard}”` : " "}
        </p>
      </div>
      <p role="status" aria-live="polite" className="mtg-status" data-tone={line?.tone ?? "info"}>
        {line ? <Bi hi={line.hi} en={line.en} /> : " "}
      </p>
      <div className="vote-pair">
        <button type="button" className="btn btn-reject" disabled={busy} onClick={() => void decide("reject")}>
          <CrossIcon /> <Bi hi="नामंज़ूर" en="Reject" />
        </button>
        <button type="button" className="btn btn-primary on-dark" disabled={busy} onClick={() => void decide("approve")}>
          <CheckIcon /> <Bi hi="मंज़ूर" en="Approve" />
        </button>
      </div>
    </section>
  );
}
