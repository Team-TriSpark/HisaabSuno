"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bi, Rupees } from "@/components/Bi";
import { LockIcon, SpeakerIcon, WarnIcon } from "@/components/Icons";
import { MicButton } from "@/components/meeting/MicButton";
import type { summary as summaryFn } from "@/lib/service";
import { getUiLang, listenLang } from "@/lib/ui-lang";
import { useVoice } from "@/lib/voice/useVoice";
import { SmsSlipList } from "@/components/SmsSlipButton";
import { LoanVote } from "@/components/loans/LoanVote";
import { CheckerApproval } from "./CheckerApproval";
import { api, type Loan } from "@/lib/client/api";
import {
  CASH_HINT_LEAD_EN,
  CASH_HINT_LEAD_HI,
  cashHintBodyEn,
  cashHintBodyHi,
  cashHintSpeechEn,
  cashHintSpeechHi,
  cashHints,
} from "@/lib/cash-hints";

type Summary = ReturnType<typeof summaryFn>;

/** English spoken summary (the Hindi one comes from the server). */
function summarySpeechEn(t: { savings: number; instalment: number; interest: number; fine: number }, expected: number): string {
  const parts: string[] = [];
  if (t.savings) parts.push(`savings ${t.savings} rupees`);
  if (t.instalment) parts.push(`instalments ${t.instalment} rupees`);
  if (t.interest) parts.push(`interest ${t.interest} rupees`);
  if (t.fine) parts.push(`fines ${t.fine} rupees`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0] || "nothing";
  return `In today's meeting: ${list}. Total cash should be ${expected} rupees. How much cash is in hand?`;
}

function cashSpeechEn(c: { status: string; difference: number }): string {
  if (c.status === "match") return "The cash matches.";
  const a = Math.abs(c.difference);
  return c.status === "short" ? `The cash is ${a} rupees short.` : `The cash is ${a} rupees extra.`;
}

export function SummaryScreen({ initial }: { initial: Summary }) {
  const router = useRouter();
  const { voice } = useVoice();
  const [s, setS] = useState<Summary>(initial);
  const [typed, setTyped] = useState("");
  const [listening, setListening] = useState(false);
  const [note, setNote] = useState<{ hi: string; en: string } | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  // maker-checker: the checker's PIN dialog, and the PIN kept for the 'close anyway' second step
  const [askPin, setAskPin] = useState(false);
  const [pinError, setPinError] = useState<{ hi: string; en: string } | null>(null);
  const checkerPin = useRef<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  // she typed in the amount box after the mic started: the heard text must not overwrite it
  const editedDuringMic = useRef(false);
  const open = s.meeting.status === "open";
  const id = s.meeting.id;

  async function refresh() {
    const r = await fetch(`/api/meetings/${id}/summary`, { cache: "no-store" });
    if (r.ok) setS(await r.json());
  }

  async function submitCash(body: { text?: string; amount?: number }) {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const r = await fetch(`/api/meetings/${id}/cash`, { method: "POST", body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) {
        setNote({ hi: "रकम समझ नहीं आई, दोबारा बोलिए या टाइप कीजिए", en: "Amount not understood. Speak again or type it." });
        const en = getUiLang() === "en";
        await voice.current.output
          .speak(en ? "Amount not understood, please say it again" : "रकम समझ नहीं आई, दोबारा बोलिए", en ? "en-IN" : "hi-IN")
          .catch(() => {});
        return;
      }
      setNote(null);
      await refresh();
      const en = getUiLang() === "en";
      await voice.current.output.speak(en ? cashSpeechEn(j.check) : j.speech, en ? "en-IN" : "hi-IN").catch(() => {});
      // after the "कम है" line, point at the most likely entry (only the first hint is spoken)
      const first = cashHints(s.entries, s.members, j.check.difference, s.group.weeklySaving)[0];
      const who = first && s.members.find((m) => m.id === first.memberId);
      if (first && who) {
        await voice.current.output
          .speak(en ? cashHintSpeechEn(first, who) : cashHintSpeechHi(first, who), en ? "en-IN" : "hi-IN")
          .catch(() => {});
      }
    } catch {
      setNote({ hi: "इंटरनेट नहीं है या सेव नहीं हुआ, दोबारा कोशिश कीजिए", en: "No internet, or it was not saved. Try again." });
    } finally {
      busyRef.current = false;
    }
  }

  async function onMic() {
    if (listening) {
      voice.current.input.stop();
      return;
    }
    voice.current.output.cancel();
    setListening(true);
    editedDuringMic.current = false;
    try {
      const text = await voice.current.input.listen({
        lang: listenLang(getUiLang()),
        maxMs: 10000,
        onInterim: (t) => {
          if (!editedDuringMic.current) setTyped(t);
        },
      });
      if (editedDuringMic.current) return; // she typed meanwhile: her typing wins
      if (text) await submitCash({ text });
      else setNote({ hi: "आवाज़ साफ़ नहीं आई, दोबारा बोलिए", en: "Could not hear clearly, please say it again" });
    } catch {
      setNote({ hi: "माइक नहीं चला, रकम टाइप कीजिए", en: "Microphone failed, type the amount" });
    } finally {
      setListening(false);
    }
  }

  async function listen() {
    const en = getUiLang() === "en";
    await voice.current.output
      .speak(en ? summarySpeechEn(s.totals, s.expected) : s.speech, en ? "en-IN" : "hi-IN")
      .catch(() => {});
  }

  async function close(force: boolean, pin?: string) {
    setBusy(true);
    if (pin !== undefined) checkerPin.current = pin;
    try {
      const r = await fetch(`/api/meetings/${id}/close`, { method: "POST", body: JSON.stringify({ force, checkerPin: checkerPin.current }) });
      if (r.status === 403 || r.status === 429) {
        const j = (await r.json().catch(() => ({}))) as { retryAfterSec?: number };
        checkerPin.current = undefined;
        setAskPin(true);
        setPinError(
          r.status === 429
            ? { hi: `बहुत बार गलत PIN। ${Math.ceil((j.retryAfterSec ?? 600) / 60)} मिनट बाद कोशिश कीजिए`, en: `Too many wrong PINs. Try again in ${Math.ceil((j.retryAfterSec ?? 600) / 60)} minutes` }
            : { hi: "PIN गलत है, दोबारा डालिए", en: "Wrong PIN, try again" },
        );
        return;
      }
      if (r.status === 409 && !force) {
        setAskPin(false);
        setPinError(null);
        setConfirmClose(true);
        return;
      }
      if (!r.ok) throw new Error(`close failed: ${r.status}`);
      setConfirmClose(false);
      setAskPin(false);
      setPinError(null);
      setNote(null);
      await refresh();
      router.refresh();
    } catch {
      setNote({ hi: "मीटिंग बंद नहीं हो पाई, दोबारा कोशिश कीजिए", en: "Could not close the meeting. Try again." });
    } finally {
      setBusy(false);
    }
  }

  // loan requests from this meeting, waiting for the group's vote (hidden when the loans API is not deployed)
  const [requests, setRequests] = useState<Loan[]>([]);
  const [loansSoon, setLoansSoon] = useState(false);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    void api.loans().then((r) => {
      if (!alive) return;
      if (r.ok) setRequests(r.data.loans.filter((l) => l.status === "requested" && (l.requestedMeetingId === id || l.requestedMeetingId === null)));
      else if (r.missing) setLoansSoon(true);
    });
    return () => {
      alive = false;
    };
  }, [open, id]);

  const hints = s.cash ? cashHints(s.entries, s.members, s.cash.difference, s.group.weeklySaving) : [];

  const tiles = [
    { hi: "बचत", en: "Savings", v: s.totals.savings },
    { hi: "किस्त", en: "Instalments", v: s.totals.instalment },
    { hi: "ब्याज", en: "Interest", v: s.totals.interest },
    { hi: "जुर्माना", en: "Fines", v: s.totals.fine },
  ];

  return (
    <>
      {!open && (
        <div role="status" className="well well--ok">
          <LockIcon size={20} />
          <span>
            <Bi hi="मीटिंग बंद और लॉक हो गई" en="Meeting closed and locked. Balances are updated." />
          </span>
        </div>
      )}

      {!open && <SmsSlipList members={s.members} groupName={s.group.name} date={s.meeting.date} entries={s.entries} />}

      <div className="page-cols">
        <div className="page-main">
          {/* the day's totals as a slip: four lines, the loan requests aside, then the cash it should come to */}
          <section className="slip sum-slip" aria-label="Totals">
            <ul className="slip-lines">
              {tiles.map((t) => (
                <li key={t.en} className="slip-line">
                  <Bi hi={t.hi} en={t.en} className="font-semibold" />
                  <Rupees n={t.v} className="amt" />
                </li>
              ))}
              <li className="slip-line slip-line--aside">
                <Bi hi="लोन की माँग" en="Loan requests (not cash)" className="font-semibold" />
                <Rupees n={s.totals.loanRequest} className="amt" />
              </li>
              {(s.totals.disbursed ?? 0) > 0 && (
                <li className="slip-line">
                  <Bi hi="लोन दिया (कैश बाहर गया)" en="Loans paid out (cash out)" className="font-semibold" />
                  <span className="amt">&minus;<Rupees n={s.totals.disbursed ?? 0} /></span>
                </li>
              )}
            </ul>
            <div className="slip-line slip-line--total sum-expected">
              <span>
                {s.expected < 0 ? (
                  <Bi hi="आज पेटी से नेट पैसा निकला" en="Net cash paid out of the box today (loans paid out minus collections)" />
                ) : (
                  <Bi hi="कैश कितना होना चाहिए" en={(s.totals.disbursed ?? 0) > 0 ? "Expected cash = collections minus loans paid out" : "Expected cash = savings + instalments + interest + fines"} />
                )}
              </span>
              {s.expected < 0 ? (
                <span className="amt">&minus;<Rupees n={-s.expected} /></span>
              ) : (
                <Rupees n={s.expected} className="amt" />
              )}
            </div>
            <button type="button" onClick={listen} className="btn btn-ghost mt-4 w-full">
              <SpeakerIcon /> <Bi hi="सुनिए" en="Listen to the summary" />
            </button>
          </section>

          <section className="ledger" aria-label="Attendance">
            <h2>
              <Bi hi={`उपस्थित ${s.totals.present}, अनुपस्थित ${s.totals.absent}`} en={`Present ${s.totals.present}, absent ${s.totals.absent}`} />
            </h2>
            {s.absent.length > 0 ? (
              <p className="ledger-text">
                {s.absent.map((m, i) => (
                  <span key={m.id}>
                    {i > 0 && ", "}
                    <Bi hi={m.nameHi} en={m.nameEn} />
                  </span>
                ))}
              </p>
            ) : (
              <p className="ledger-text text-muted">
                <Bi hi="कोई अनुपस्थित नहीं" en="No one absent" />
              </p>
            )}
          </section>

        </div>

        <div className="page-side">
          {s.pending.length > 0 && (
            <section role="alert" className="well well--warn">
              <WarnIcon size={20} />
              <div className="min-w-0 flex-1">
                <h2 className="!text-lg text-warn">
                  <Bi hi={`${s.pending.length} सदस्यों की एंट्री बाकी है`} en={`${s.pending.length} members still pending`} />
                </h2>
                <ul className="name-chips mt-2" aria-label="Pending members">
                  {s.pending.map((m) => (
                    <li key={m.id} className="name-chip">
                      <Bi hi={m.nameHi} en={m.nameEn} />
                    </li>
                  ))}
                </ul>
                {open && (
                  <Link href={`/meeting/${id}`} className="btn btn-accent mt-3 w-full">
                    <Bi hi="एंट्री पूरी करें" en="Go back and finish" />
                  </Link>
                )}
              </div>
            </section>
          )}
          {open && requests.length > 0 && (
            <section aria-label="Loan vote">
              <h2 className="!text-lg mb-3">
                <Bi hi={`लोन पर वोट (${requests.length})`} en={`Vote on loans (${requests.length})`} />
              </h2>
              <LoanVote
                requests={requests}
                meetingId={id}
                onDecided={(loan) => {
                  setRequests((rs) => rs.filter((r) => r.id !== loan.id));
                  void refresh();
                }}
              />
            </section>
          )}
          {open && loansSoon && s.totals.loanRequest > 0 && (
            <p className="well text-sm">
              <span>
                <Bi hi="लोन पर वोट जल्द आ रहा है। अभी माँग रजिस्टर में दर्ज है।" en="Voting on loans is coming soon. The request is recorded in the register." />
              </span>
            </p>
          )}
          <section className="cash" aria-label="Cash check">
            <h2 className="cash-q">
              <Bi hi="हाथ में कितना कैश है?" en="How much cash is in hand?" />
            </h2>

            {open && (
              <div className="cash-input">
                <MicButton listening={listening} busy={false} onClick={onMic} />
                <form
                  className="mtg-type-row w-full"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (typed.trim()) void submitCash({ text: typed.trim() });
                  }}
                >
                  <input
                    value={typed}
                    onChange={(e) => {
                      editedDuringMic.current = true;
                      setTyped(e.target.value);
                    }}
                    inputMode="text"
                    placeholder="2250"
                    aria-label="Cash in hand"
                    className="mtg-input"
                  />
                  <button className="btn btn-primary on-dark !px-4" type="submit">
                    <Bi hi="जाँचें" en="Check" />
                  </button>
                </form>
              </div>
            )}
            {note && (
              <p role="alert" className="well well--warn mt-3 text-sm font-semibold text-warn">
                <span>
                  <Bi hi={note.hi} en={note.en} />
                </span>
              </p>
            )}

            {s.cash && (
              <div aria-live="polite" className="cash-result" data-status={s.cash.status}>
                <p className="text-sm text-ink">
                  <Bi
                    hi={<>गिना हुआ कैश <b><Rupees n={s.cash.counted} /></b>, होना चाहिए <b><Rupees n={s.cash.expected} /></b></>}
                    en={<>Cash counted<span className="en-only"> <b><Rupees n={s.cash.counted} /></b></span>, expected<span className="en-only"> <b><Rupees n={s.cash.expected} /></b></span></>}
                  />
                </p>
                <p className="cash-verdict">
                  <Bi hi={s.cashTextHi} en={s.cashTextEn} />
                </p>
                {hints.length > 0 && (
                  <div className="mt-3 text-sm text-ink" aria-label="Cash hints">
                    <p className="font-semibold">
                      <Bi hi={CASH_HINT_LEAD_HI} en={CASH_HINT_LEAD_EN} />
                    </p>
                    <ul className="mt-1 grid gap-1">
                      {hints.map((h) => {
                        const m = s.members.find((x) => x.id === h.memberId);
                        if (!m) return null;
                        const body = <Bi hi={cashHintBodyHi(h, m)} en={cashHintBodyEn(h, m)} />;
                        return (
                          <li key={`${h.memberId}-${h.field}`} className="break-words">
                            {open ? (
                              <Link href={`/meeting/${id}`} className="underline underline-offset-2">
                                {body}
                              </Link>
                            ) : (
                              body
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>

          <div className="page-action">
            {open ? (
              <>
                {confirmClose ? (
                  <div role="alertdialog" className="well well--warn block">
                    <p className="mb-3 font-bold text-ink">
                      <Bi
                        hi={`${s.pending.length} सदस्य बाकी हैं। फिर भी बंद करें?`}
                        en={`${s.pending.length} members have no entry. Close anyway? Their balances stay unchanged.`}
                      />
                    </p>
                    <div className="flex gap-2">
                      <button type="button" disabled={busy} onClick={() => close(true)} className="btn btn-primary on-dark flex-1">
                        <Bi hi="हाँ, बंद करें" en="Yes, close" />
                      </button>
                      <button type="button" onClick={() => setConfirmClose(false)} className="btn btn-ghost flex-1">
                        <Bi hi="रुकिए" en="Wait" />
                      </button>
                    </div>
                  </div>
                ) : askPin ? (
                  <CheckerApproval
                    role={s.approval.role}
                    demoHint={s.approval.demoHint}
                    busy={busy}
                    error={pinError}
                    onSubmit={(pin) => close(false, pin)}
                    onCancel={() => {
                      setAskPin(false);
                      setPinError(null);
                    }}
                  />
                ) : (
                  <button type="button" disabled={busy} onClick={() => (s.approval.required ? setAskPin(true) : close(false))} className="btn btn-primary on-dark w-full !min-h-16 text-lg">
                    <LockIcon /> <Bi hi="मीटिंग बंद करें" en="Close meeting and update balances" />
                  </button>
                )}
              </>
            ) : (
              <div className="grid gap-2">
                <Link href={`/meetings/${id}/register`} className="btn btn-primary on-dark !min-h-16">
                  <Bi hi="रजिस्टर देखें और छापें" en="View and print register" />
                </Link>
                <Link href={`/meetings/${id}/lokos`} className="btn btn-ghost">
                  <Bi hi="LokOS में भरने की शीट" en="LokOS entry sheet (for the e-bookkeeper)" />
                </Link>
                <Link href={`/meetings/${id}/minutes`} className="btn btn-ghost">
                  <Bi hi="कार्यवाही (मिनट्स) सुनें" en="Hear the minutes" />
                </Link>
                <Link href="/" className="btn btn-ghost">
                  <Bi hi="होम" en="Home" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
