"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Bi, Rupees } from "@/components/Bi";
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
    const r = await fetch(`/api/meetings/${id}/close`, { method: "POST", body: JSON.stringify({ force }) });
    setBusy(false);
    if (r.status === 409 && !force) {
      setConfirmClose(true);
      return;
    }
    if (r.ok) {
      setConfirmClose(false);
      await refresh();
      router.refresh();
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
        <div role="status" className="mb-3 rounded-xl bg-green-soft p-3 text-center font-bold text-green-dark">
          🔒 मीटिंग बंद और लॉक हो गई<span className="en !text-green-dark">Meeting closed and locked. Balances are updated.</span>
        </div>
      )}

      <section className="card mb-3 p-3">
        <div className="grid grid-cols-2 gap-2">
          {tiles.map((t) => (
            <div key={t.en} className="rounded-xl bg-green-soft px-3 py-2">
              <Bi hi={t.hi} en={t.en} />
              <div className="text-xl font-bold text-green-dark">
                <Rupees n={t.v} />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between rounded-xl bg-turmeric-soft px-3 py-2">
          <Bi hi="लोन की माँग" en="Loan requests (not cash)" />
          <b className="text-lg">
            <Rupees n={s.totals.loanRequest} />
          </b>
        </div>
        <div className="mt-3 rounded-2xl bg-green-deep px-4 py-3 text-white">
          <p className="text-sm text-white/80">
            कैश कितना होना चाहिए<span className="en en-light">Expected cash = savings + instalments + interest + fines</span>
          </p>
          <p className="text-3xl font-bold tabular-nums"><Rupees n={s.expected} /></p>
        </div>
        <button onClick={listen} className="btn btn-ghost mt-3 w-full">
          🔊 <Bi hi="सुनिए" en="Listen to the summary" />
        </button>
      </section>

      <section className="card mb-3 p-3">
        <h2 className="mb-1 font-bold text-green-dark">
          <Bi hi={`उपस्थित ${s.totals.present} · अनुपस्थित ${s.totals.absent}`} en="Present · absent" />
        </h2>
        {s.absent.length > 0 ? (
          <p className="text-sm">{s.absent.map((m) => m.nameHi).join(", ")}</p>
        ) : (
          <p className="text-sm text-muted">कोई अनुपस्थित नहीं</p>
        )}
      </section>

      {s.pending.length > 0 && (
        <section role="alert" className="mb-3 rounded-2xl border-2 border-warn bg-warn-soft p-3">
          <h2 className="font-bold text-warn">
            ⚠ {s.pending.length} सदस्यों की एंट्री बाकी है<span className="en !text-warn">Members still pending</span>
          </h2>
          <p className="mt-1 text-sm">{s.pending.map((m) => m.nameHi).join(", ")}</p>
          {open && (
            <Link href={`/meeting/${id}`} className="btn btn-accent mt-2 w-full">
              <Bi hi="एंट्री पूरी करें" en="Go back and finish" />
            </Link>
          )}
        </section>
      )}

      <section className="card mb-3 p-3" aria-label="Cash check">
        <h2 className="text-xl font-bold text-green-dark">
          हाथ में कितना कैश है?<span className="en">How much cash is in hand?</span>
        </h2>

        {open && (
          <div className="mt-3 flex flex-col items-center gap-3">
            <MicButton listening={listening} busy={false} onClick={onMic} />
            <form
              className="flex w-full gap-2"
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
                className="min-h-14 min-w-0 flex-1 rounded-xl border-2 border-line bg-white px-3 text-lg"
              />
              <button className="btn btn-primary on-dark !min-h-14 !px-4" type="submit">
                <Bi hi="जाँचें" en="Check" />
              </button>
            </form>
          </div>
        )}
        {note && (
          <p role="alert" className="mt-2 rounded-xl bg-warn-soft p-2 text-sm font-semibold text-warn">
            {note.hi}
            <span className="en !text-warn">{note.en}</span>
          </p>
        )}

        {s.cash && (
          <div
            aria-live="polite"
            className={`mt-3 rounded-2xl p-4 text-center ${s.cash.status === "match" ? "bg-green-soft text-green-dark" : "bg-warn-soft text-warn"}`}
          >
            <p className="text-sm">
              गिना हुआ कैश <b><Rupees n={s.cash.counted} /></b> · होना चाहिए <b><Rupees n={s.cash.expected} /></b>
            </p>
            <p className="mt-1 text-2xl font-bold">
              {s.cashTextHi}
              <span className="en !text-current opacity-80">{s.cashTextEn}</span>
            </p>
          </div>
        )}
      </section>

      {open ? (
        <>
          {confirmClose ? (
            <div role="alertdialog" className="card border-2 border-warn p-3">
              <p className="mb-2 font-bold">
                {s.pending.length} सदस्य बाकी हैं। फिर भी बंद करें?
                <span className="en">Some members have no entry. Close anyway? Their balances stay unchanged.</span>
              </p>
              <div className="flex gap-2">
                <button disabled={busy} onClick={() => close(true)} className="btn btn-primary on-dark flex-1">
                  <Bi hi="हाँ, बंद करें" en="Yes, close" />
                </button>
                <button onClick={() => setConfirmClose(false)} className="btn btn-ghost flex-1">
                  <Bi hi="रुकिए" en="Wait" />
                </button>
              </div>
            </div>
          ) : (
            <button disabled={busy} onClick={() => close(false)} className="btn btn-primary on-dark w-full !min-h-16 text-lg">
              🔒 <Bi hi="मीटिंग बंद करें" en="Close meeting and update balances" />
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
    </>
  );
}
