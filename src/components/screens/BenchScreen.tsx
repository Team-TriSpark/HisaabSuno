"use client";

import { useEffect, useRef, useState } from "react";
import { Bi } from "@/components/Bi";
import { api, type BenchEngineResult } from "@/lib/client/api";
import { DEMO_MEMBERS } from "@/lib/demo";
import { parseUtterance } from "@/lib/parse/entry";
import type { EntryFields, RosterMember } from "@/lib/types";
import { BrowserSpeechInput } from "@/lib/voice/browser";

/**
 * Team tool (not for members): read a phrase aloud once; the browser engine transcribes live while
 * MediaRecorder keeps the audio, which goes to /api/bench/transcribe for the server engines (Sarvam, Wispr).
 * Every transcript goes through our parser, and the page tallies how often each engine got the fields exactly
 * right. Plain styling on purpose.
 */
const PHRASES: Array<{ text: string; lang: string; expect: Partial<EntryFields> }> = [
  { text: "सौ बचत पाँच सौ किस्त", lang: "hi-IN", expect: { savings: 100, instalment: 500 } },
  { text: "सुनीता सौ रुपये बचत", lang: "hi-IN", expect: { savings: 100 } },
  { text: "दो सौ बचत, एक हज़ार किस्त, पचास ब्याज", lang: "hi-IN", expect: { savings: 200, instalment: 1000, interest: 50 } },
  { text: "रेखा का डेढ़ सौ बचत", lang: "hi-IN", expect: { savings: 150 } },
  { text: "ढाई हज़ार किस्त", lang: "hi-IN", expect: { instalment: 2500 } },
  { text: "पचास रुपये जुर्माना", lang: "hi-IN", expect: { fine: 50 } },
  { text: "सौ बचत और दो हज़ार लोन चाहिए", lang: "hi-IN", expect: { savings: 100, loanRequest: 2000 } },
  { text: "savings hundred, kisht five hundred", lang: "en-IN", expect: { savings: 100, instalment: 500 } },
  { text: "bachat 100 kisht 500", lang: "hi-IN", expect: { savings: 100, instalment: 500 } },
  { text: "one hundred savings five hundred instalment", lang: "en-IN", expect: { savings: 100, instalment: 500 } },
  { text: "शंभर बचत पाचशे हप्ता", lang: "mr-IN", expect: { savings: 100, instalment: 500 } },
  { text: "একশো সঞ্চয় পাঁচশো কিস্তি", lang: "bn-IN", expect: { savings: 100, instalment: 500 } },
];

const ROSTER: RosterMember[] = DEMO_MEMBERS.map((m, i) => ({
  id: i + 1,
  rollNo: i + 1,
  nameHi: m.nameHi,
  nameEn: m.nameEn,
  nameLocal: m.nameLocal ?? null,
  lang: m.lang,
  savings: m.savings,
  loanLeft: m.loanLeft,
  usualInstalment: m.usualInstalment,
}));

const FIELDS = ["savings", "instalment", "interest", "fine", "loanRequest"] as const;

/** Exactly right = every money field equals the expected value (absent fields count as 0). */
function fieldsRight(text: string, expect: Partial<EntryFields>): boolean {
  const r = parseUtterance(text, { roster: ROSTER, currentMemberId: 1 });
  return FIELDS.every((f) => (r.fields[f] ?? 0) === (expect[f] ?? 0));
}

interface Row {
  phrase: number;
  engine: string;
  text: string;
  ok: boolean;
  ms?: number;
  error?: string;
}

export function BenchScreen() {
  const [i, setI] = useState(0);
  const [rec, setRec] = useState(false);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [note, setNote] = useState("");
  const mr = useRef<MediaRecorder | null>(null);
  const sr = useRef<BrowserSpeechInput | null>(null);
  const browserText = useRef<Promise<string> | null>(null);
  const t0 = useRef(0);
  const capTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const discard = useRef(false);

  // leaving the page: stop the recorder and release the microphone, and drop the clip
  useEffect(
    () => () => {
      discard.current = true;
      if (capTimer.current) clearTimeout(capTimer.current);
      sr.current?.abort();
      if (mr.current && mr.current.state !== "inactive") mr.current.stop();
    },
    [],
  );
  const p = PHRASES[i];

  async function start() {
    setNote("");
    setLive("");
    discard.current = false;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setNote("माइक नहीं मिला या अनुमति नहीं मिली। / Microphone not available or permission denied.");
      return;
    }
    const chunks: Blob[] = [];
    const m = new MediaRecorder(stream);
    m.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    m.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      if (discard.current) return;
      const blob = new Blob(chunks, { type: m.mimeType || "audio/webm" });
      setBusy(true);
      const bText = (await browserText.current?.catch(() => "")) ?? "";
      const browserMs = Date.now() - t0.current;
      const out: Row[] = [{ phrase: i, engine: "browser", text: bText, ok: !!bText && fieldsRight(bText, p.expect), ms: browserMs }];
      const r = await api.benchTranscribe(blob, p.lang);
      if (r.ok) {
        for (const e of r.data.results as BenchEngineResult[]) {
          out.push({ phrase: i, engine: e.engine, text: e.text ?? "", ok: !e.error && !!e.text && fieldsRight(e.text, p.expect), ms: e.ms, error: e.error });
        }
      } else {
        setNote(r.missing ? "/api/bench/transcribe is not deployed yet: browser engine only." : `Server engines failed: ${r.error}`);
      }
      setRows((rs) => [...out, ...rs]);
      setBusy(false);
    };
    mr.current = m;
    m.start();
    t0.current = Date.now();
    const s = new BrowserSpeechInput();
    sr.current = s;
    browserText.current = s.isSupported() ? s.listen({ lang: p.lang, onInterim: setLive, maxMs: 15000 }) : Promise.resolve("");
    capTimer.current = setTimeout(stop, 15000); // a recording left running is cut at 15 s
    setRec(true);
  }

  function stop() {
    if (capTimer.current) clearTimeout(capTimer.current);
    sr.current?.stop();
    if (mr.current && mr.current.state !== "inactive") mr.current.stop();
    setRec(false);
  }

  const engines = [...new Set(rows.map((r) => r.engine))];
  const tally = engines.map((e) => {
    const rs = rows.filter((r) => r.engine === e);
    const ok = rs.filter((r) => r.ok).length;
    const ms = rs.filter((r) => r.ms).map((r) => r.ms!);
    return { e, n: rs.length, ok, pct: rs.length ? Math.round((ok / rs.length) * 100) : 0, ms: ms.length ? Math.round(ms.reduce((a, b) => a + b, 0) / ms.length) : null };
  });

  return (
    <div className="bench">
      <p className="book-note"><Bi hi="टीम के लिए: वाक्य ज़ोर से पढ़िए, फिर रोकिए। हर इंजन का लिखा हमारे पार्सर से जाँचा जाता है; ✓ का मतलब हर रकम बिल्कुल सही आई।" en="Team tool. Read the phrase aloud, then stop. Each engine's transcript goes through our parser; ✓ means every amount came out exactly right." /></p>
      <label className="field mt-4">
        <span><Bi hi="वाक्य" en="Phrase" /></span>
        <select className="mtg-input" value={i} onChange={(e) => setI(Number(e.target.value))} disabled={rec || busy}>
          {PHRASES.map((ph, k) => (
            <option key={k} value={k}>
              {k + 1}. {ph.text} ({ph.lang})
            </option>
          ))}
        </select>
      </label>
      <p className="bench-phrase" lang={p.lang}>
        {p.text}
      </p>
      <div className="row-actions">
        {rec ? (
          <button type="button" className="btn btn-reject" onClick={stop}>
            <Bi hi="रोकें" en="Stop" />
          </button>
        ) : (
          <button type="button" className="btn btn-primary on-dark" onClick={() => void start()} disabled={busy}>
            <Bi hi="रिकॉर्ड करें" en="Record" />
          </button>
        )}
        <button type="button" className="btn btn-ghost" onClick={() => setI((k) => (k + 1) % PHRASES.length)} disabled={rec || busy}>
          <Bi hi="अगला वाक्य" en="Next phrase" />
        </button>
      </div>
      <p className="home-voice-heard" aria-live="polite">
        {rec ? live : busy ? <Bi hi="लिख रहे हैं…" en="Transcribing…" /> : " "}
      </p>
      {note && <p className="well well--warn text-sm"><span>{note}</span></p>}

      {tally.length > 0 && (
        <table className="register bench-table mt-4">
          <thead>
            <tr>
              <th><Bi hi="इंजन" en="Engine" /></th>
              <th className="num"><Bi hi="क्लिप" en="Clips" /></th>
              <th className="num"><Bi hi="सब रकम सही" en="Fields exact" /></th>
              <th className="num"><Bi hi="औसत ms" en="Avg ms" /></th>
            </tr>
          </thead>
          <tbody>
            {tally.map((t) => (
              <tr key={t.e}>
                <td>{t.e}</td>
                <td className="num">{t.n}</td>
                <td className="num">
                  {t.ok}/{t.n} ({t.pct}%)
                </td>
                <td className="num">{t.ms ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {rows.length > 0 && (
        <div className="sheet-scroll mt-4" tabIndex={0}>
          <table className="register bench-table">
            <thead>
              <tr>
                <th className="num">#</th>
                <th><Bi hi="इंजन" en="Engine" /></th>
                <th><Bi hi="क्या लिखा" en="Transcript" /></th>
                <th><Bi hi="सही" en="OK" /></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, k) => (
                <tr key={k}>
                  <td className="num">{r.phrase + 1}</td>
                  <td>{r.engine}</td>
                  <td>{r.error ? `error: ${r.error}` : r.text || "—"}</td>
                  <td>{r.ok ? "✓" : "✗"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
