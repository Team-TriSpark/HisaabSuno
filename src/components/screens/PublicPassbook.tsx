"use client";

import { useEffect, useState } from "react";
import { Bi, Rupees } from "@/components/Bi";
import { useUiEn } from "@/components/hooks";
import { LockIcon, SpeakerIcon, StopIcon } from "@/components/Icons";
import { onSpeechStopped, stopAllSpeech } from "@/lib/voice/speech-bus";
import { StateNote } from "@/components/StateNote";
import { ReceiptNo } from "@/components/receipt/ReceiptNo";
import { api, type SharedPassbook } from "@/lib/client/api";
import { formatIndian, passbookSpeech, SPEECH_LANG } from "@/lib/readback";
import type { Lang } from "@/lib/types";
import { useVoice } from "@/lib/voice/useVoice";

type Load = { kind: "loading" } | { kind: "ok"; p: SharedPassbook } | { kind: "expired" } | { kind: "offline" } | { kind: "error" };

const tagFor = (lang: string) => (SPEECH_LANG as Record<string, string>)[lang] ?? `${lang}-IN`;

/**
 * The page behind a WhatsApp passbook link: her name, her savings and loan in big figures, and one button that
 * speaks it in her own language. Read-only, no login, nothing to change.
 */
export function PublicPassbook({ token }: { token: string }) {
  const [st, setSt] = useState<Load>({ kind: "loading" });
  const [speaking, setSpeaking] = useState(false);
  // Stop (here, on the Stop bar, or a language switch) ends it even if the engine never reports back
  useEffect(() => onSpeechStopped(() => setSpeaking(false)), []);
  const { voice } = useVoice();
  const en = useUiEn();

  useEffect(() => {
    let alive = true;
    void api.sharedPassbook(token).then((r) => {
      if (!alive) return;
      if (r.ok) setSt({ kind: "ok", p: r.data });
      else if (r.offline) setSt({ kind: "offline" });
      else if (r.status === 404 || r.status === 410 || r.status === 400 || r.status === 403) setSt({ kind: "expired" });
      else setSt({ kind: "error" });
    });
    return () => {
      alive = false;
    };
  }, [token]);

  if (st.kind === "loading") return <StateNote kind="loading" />;
  if (st.kind === "expired") {
    return (
      <StateNote
        kind="error"
        back={false}
        hi="यह लिंक पुराना हो गया है या गलत है (लिंक 30 दिन चलता है)। समूह की हिसाब रखने वाली दीदी से नया लिंक माँगिए।"
        en="This link has expired or is wrong (links last 30 days). Ask the group's bookkeeper for a new one."
      />
    );
  }
  if (st.kind === "offline") return <StateNote kind="offline" back={false} />;
  if (st.kind === "error") return <StateNote kind="error" back={false} />;

  const { member: m, group } = st.p;
  const lang = (en ? "en" : m.lang) as Lang;
  const speech = en
    ? `${m.nameEn}, your total savings are ${m.savings} rupees${m.loanLeft > 0 ? ` and your loan left is ${m.loanLeft} rupees` : " and you have no loan left"}.`
    : passbookSpeech({ nameHi: m.nameHi, nameLocal: m.nameLocal ?? null, lang: m.lang as Lang, savings: m.savings, loanLeft: m.loanLeft });
  const shown = en
    ? `${m.nameEn}, your total savings are ₹${formatIndian(m.savings)}${m.loanLeft > 0 ? ` and your loan left is ₹${formatIndian(m.loanLeft)}` : " and you have no loan left"}.`
    : passbookSpeech({ nameHi: m.nameHi, nameLocal: m.nameLocal ?? null, lang: m.lang as Lang, savings: m.savings, loanLeft: m.loanLeft }, true);

  async function listen() {
    setSpeaking(true);
    try {
      await voice.current.output.speak(speech, en ? "en-IN" : tagFor(lang));
    } catch {
      /* the sentence is on screen */
    }
    setSpeaking(false);
  }

  return (
    <div className="page-cols">
    <div className="pub page-main">
      <p className="book-sub">{group.name}</p>
      <h1 className="pub-name">
        <span className="hi">{m.nameLocal || m.nameHi}</span>
        <span className="en-only" lang="en">
          {m.nameEn}
        </span>
      </h1>
      <dl className="pub-figs">
        <div>
          <dt>
            <Bi hi="कुल बचत" en="Total savings" />
          </dt>
          <dd className="text-green-deep">
            <Rupees n={m.savings} />
          </dd>
        </div>
        <div>
          <dt>
            <Bi hi="बाकी लोन" en="Loan left" />
          </dt>
          <dd className="text-warn">
            <Rupees n={m.loanLeft} />
          </dd>
        </div>
      </dl>
      <button type="button" onClick={() => (speaking ? stopAllSpeech() : void listen())} className="btn btn-primary on-dark w-full !min-h-20 text-xl" aria-live="polite">
        {speaking ? <StopIcon size={30} /> : <SpeakerIcon size={30} />} {speaking ? <Bi hi="रोकें" en="Stop" /> : <Bi hi="सुनिए" en="Listen" />}
      </button>
      <p className="slip-readback mt-4">
        <SpeakerIcon />
        <span lang={lang}>{shown}</span>
      </p>
    </div>
    <div className="page-side">
      {st.p.history && st.p.history.length > 0 && (
        <section className="ledger" aria-label="History">
          <h2>
            <Bi hi="पिछली मीटिंगें" en="Recent meetings" />
          </h2>
          {/* column heads once; each row keeps its labels for screen readers */}
          <div className="pub-hist pub-hist-head" aria-hidden>
            <span />
            <Bi hi="बचत" en="Savings" />
            <Bi hi="किस्त" en="Instalment" />
          </div>
          <ul>
            {st.p.history.slice(0, 8).map((h, i) => (
              <li key={i} className="ledger-row pub-hist">
                <span className="ledger-date">{h.date.split("-").reverse().join("/")}</span>
                {h.absent ? (
                  <span className="pub-hist-absent text-sm text-muted">
                    <Bi hi="अनुपस्थित" en="Absent" />
                  </span>
                ) : (
                  <>
                    {/* the two figures line up under the column heads */}
                    <span className="pub-hist-fig">
                      <span className="sr-only">{en ? "Savings" : "बचत"}</span>
                      <Rupees n={h.savings} className="pub-hist-amt" />
                    </span>
                    <span className="pub-hist-fig">
                      <span className="sr-only">{en ? "Instalment" : "किस्त"}</span>
                      {h.instalment > 0 ? <Rupees n={h.instalment} className="pub-hist-amt" /> : <span className="pub-hist-amt text-muted" aria-label="none">–</span>}
                    </span>
                  </>
                )}
                {h.receipt ? <ReceiptNo code={h.receipt} /> : null}
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="well text-sm">
        <LockIcon size={18} />
        <span>
          <Bi hi="यह सिर्फ़ देखने और सुनने के लिए है। कुछ बदला नहीं जा सकता।" en="View and listen only. Nothing here can be changed." />
        </span>
      </p>
    </div>
    </div>
  );
}
