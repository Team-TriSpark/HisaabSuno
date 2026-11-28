"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Bi, Rupees } from "@/components/Bi";
import { LockIcon, SpeakerIcon, WarnIcon } from "@/components/Icons";
import { MicButton } from "@/components/meeting/MicButton";
import type { summary as summaryFn } from "@/lib/service";
import { useVoice } from "@/lib/voice/useVoice";

type Summary = ReturnType<typeof summaryFn>;

export function SummaryScreen({ initial }: { initial: Summary }) {
  const router = useRouter();
  const { voice } = useVoice();
  const [s, setS] = useState<Summary>(initial);
  const [typed, setTyped] = useState("");
  const [listening, setListening] = useState(false);
  const [note, setNote] = useState<{ hi: string; en: string } | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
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
        await voice.current.output.speak("रकम समझ नहीं आई, दोबारा बोलिए", "hi-IN").catch(() => {});
        return;
      }
      setNote(null);
      await refresh();
      await voice.current.output.speak(j.speech, "hi-IN").catch(() => {});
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
    try {
      const text = await voice.current.input.listen({ lang: "hi-IN", maxMs: 10000, onInterim: setTyped });
      if (text) await submitCash({ text });
      else setNote({ hi: "आवाज़ साफ़ नहीं आई, दोबारा बोलिए", en: "Could not hear clearly, please say it again" });
    } catch {
      setNote({ hi: "माइक नहीं चला, रकम टाइप कीजिए", en: "Microphone failed, type the amount" });
    } finally {
      setListening(false);
    }
  }

  async function listen() {
    await voice.current.output.speak(s.speech, "hi-IN").catch(() => {});
  }

  async function close(force: boolean) {
    setBusy(true);
    try {
      const r = await fetch(`/api/meetings/${id}/close`, { method: "POST", body: JSON.stringify({ force }) });
      if (r.status === 409 && !force) {
        setConfirmClose(true);
        return;
      }
      if (!r.ok) throw new Error(`close failed: ${r.status}`);
      setConfirmClose(false);
      setNote(null);
      await refresh();
      router.refresh();
    } catch {
      setNote({ hi: "मीटिंग बंद नहीं हो पाई, दोबारा कोशिश कीजिए", en: "Could not close the meeting. Try again." });
    } finally {
      setBusy(false);
    }
  }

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
            मीटिंग बंद और लॉक हो गई<span className="en" lang="en">Meeting closed and locked. Balances are updated.</span>
          </span>
        </div>
      )}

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
            </ul>
            <div className="slip-line slip-line--total sum-expected">
              <span>
                कैश कितना होना चाहिए<span className="en" lang="en">Expected cash = savings + instalments + interest + fines</span>
              </span>
              <Rupees n={s.expected} className="amt" />
            </div>
            <button type="button" onClick={listen} className="btn btn-ghost mt-4 w-full">
              <SpeakerIcon /> <Bi hi="सुनिए" en="Listen to the summary" />
            </button>
          </section>

          <section className="ledger" aria-label="Attendance">
            <h2>
              <Bi hi={`उपस्थित ${s.totals.present}, अनुपस्थित ${s.totals.absent}`} en="Present, absent" />
            </h2>
            {s.absent.length > 0 ? (
              <p className="ledger-text">{s.absent.map((m) => m.nameHi).join(", ")}</p>
            ) : (
              <p className="ledger-text text-muted">कोई अनुपस्थित नहीं</p>
            )}
          </section>

        </div>

        <div className="page-side">
          {s.pending.length > 0 && (
            <section role="alert" className="well well--warn">
              <WarnIcon size={20} />
              <div className="min-w-0 flex-1">
                <h2 className="!text-lg text-warn">
                  {s.pending.length} सदस्यों की एंट्री बाकी है<span className="en" lang="en">Members still pending</span>
                </h2>
                <p className="mt-1 text-sm text-ink">{s.pending.map((m) => m.nameHi).join(", ")}</p>
                {open && (
                  <Link href={`/meeting/${id}`} className="btn btn-accent mt-3 w-full">
                    <Bi hi="एंट्री पूरी करें" en="Go back and finish" />
                  </Link>
                )}
              </div>
            </section>
          )}
          <section className="cash" aria-label="Cash check">
            <h2 className="cash-q">
              हाथ में कितना कैश है?<span className="en" lang="en">How much cash is in hand?</span>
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
                    onChange={(e) => setTyped(e.target.value)}
                    inputMode="text"
                    placeholder="2250 या दो हज़ार दो सौ पचास"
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
                  {note.hi}
                  <span className="en" lang="en">{note.en}</span>
                </span>
              </p>
            )}

            {s.cash && (
              <div aria-live="polite" className="cash-result" data-status={s.cash.status}>
                <p className="text-sm text-ink">
                  गिना हुआ कैश <b><Rupees n={s.cash.counted} /></b>, होना चाहिए <b><Rupees n={s.cash.expected} /></b>
                </p>
                <p className="cash-verdict">
                  {s.cashTextHi}
                  <span className="en" lang="en">{s.cashTextEn}</span>
                </p>
              </div>
            )}
          </section>

          <div className="page-action">
            {open ? (
              <>
                {confirmClose ? (
                  <div role="alertdialog" className="well well--warn block">
                    <p className="mb-3 font-bold text-ink">
                      {s.pending.length} सदस्य बाकी हैं। फिर भी बंद करें?
                      <span className="en" lang="en">Some members have no entry. Close anyway? Their balances stay unchanged.</span>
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
                ) : (
                  <button type="button" disabled={busy} onClick={() => close(false)} className="btn btn-primary on-dark w-full !min-h-16 text-lg">
                    <LockIcon /> <Bi hi="मीटिंग बंद करें" en="Close meeting and update balances" />
                  </button>
                )}
              </>
            ) : (
              <div className="grid gap-2">
                <Link href={`/meetings/${id}/register`} className="btn btn-primary on-dark !min-h-16">
                  <Bi hi="रजिस्टर देखें और छापें" en="View and print register" />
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
