"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { parseUtterance } from "@/lib/parse/entry";
import { buildReadback, formatIndian } from "@/lib/readback";
import { EMPTY_FIELDS, type CoreLang, type RosterMember } from "@/lib/types";

type Band = {
  lang: CoreLang;
  key: string;
  label: string;
  font: string;
  tag: string;
  example: string;
  name: string;
  nameLocal: string | null;
  sav: string;
  inst: string;
  yes: string;
  no: string;
  /** shown when no amount was heard, then the example to say */
  unclear: string;
  sayLike: string;
  /** shown after a spoken "no" */
  rejected: string;
  /** every other word on the set: a band shows its own language only */
  plate: string;
  bookOf: string;
  entryOf: string;
  savedLabel: string;
  loanLeftLabel: string;
  loanWord: string;
  play: string;
  hint: string;
  stamp: string;
  wrote: string;
  next: string;
  onAir: string;
  noVoice: string;
};

const DEV = '"Rozha One", "Noto Sans Devanagari", serif';
const HIND = '"Hind", "Noto Sans Devanagari", sans-serif';
const BANDS: Band[] = [
  {
    lang: "hi",
    key: "हिं",
    label: "हिन्दी",
    font: DEV,
    tag: "hi-IN",
    example: "सौ बचत, पाँच सौ किस्त",
    name: "सुनीता देवी",
    nameLocal: null,
    sav: "बचत",
    inst: "किस्त",
    yes: "हाँ, सही है",
    no: "नहीं",
    unclear: "समझ नहीं आया।",
    sayLike: "ऐसे बोलिए:",
    rejected: "कुछ जमा नहीं हुआ। फिर से बोलिए।",
    plate: "हिसाब सुनो",
    bookOf: "सुनीता देवी की बही",
    entryOf: "सुनीता देवी, आज की एंट्री",
    savedLabel: "कुल बचत",
    loanLeftLabel: "बाकी लोन",
    loanWord: "लोन",
    play: "सुनाओ",
    hint: "“सुनाओ” दबाइए और आज की एंट्री सुनिए।",
    stamp: "जमा",
    wrote: "उनकी “हाँ” से ही बही में लिखा गया।",
    next: "अब पूरी मीटिंग चलाइए",
    onAir: "प्रसारण",
    noVoice: "इस ब्राउज़र में हिन्दी आवाज़ नहीं है, इसलिए यहाँ लिखकर दिखाया है। ऐप में भी ऐसा ही होता है।",
  },
  {
    lang: "kn",
    key: "ಕ",
    label: "ಕನ್ನಡ",
    font: '"Noto Sans Kannada", sans-serif',
    tag: "kn-IN",
    example: "ನೂರು ಉಳಿತಾಯ, ಐನೂರು ಕಂತು",
    name: "ಸುನೀತಾ ದೇವಿ",
    nameLocal: "ಸುನೀತಾ ದೇವಿ",
    sav: "ಉಳಿತಾಯ",
    inst: "ಕಂತು",
    yes: "ಹೌದು, ಸರಿ",
    no: "ಇಲ್ಲ",
    unclear: "ಅರ್ಥವಾಗಲಿಲ್ಲ.",
    sayLike: "ಹೀಗೆ ಹೇಳಿ:",
    rejected: "ಏನೂ ಜಮಾ ಆಗಿಲ್ಲ. ಮತ್ತೆ ಹೇಳಿ.",
    plate: "HisaabSuno",
    bookOf: "ಸುನೀತಾ ದೇವಿ ಅವರ ಪುಸ್ತಕ",
    entryOf: "ಸುನೀತಾ ದೇವಿ, ಇಂದಿನ ನಮೂದು",
    savedLabel: "ಒಟ್ಟು ಉಳಿತಾಯ",
    loanLeftLabel: "ಉಳಿದ ಸಾಲ",
    loanWord: "ಸಾಲ",
    play: "ಓದಿ ಹೇಳಿ",
    hint: "“ಓದಿ ಹೇಳಿ” ಒತ್ತಿ, ಇಂದಿನ ನಮೂದನ್ನು ಕೇಳಿ.",
    stamp: "ಜಮಾ",
    wrote: "ಅವರ “ಹೌದು” ಮಾತ್ರ ಪುಸ್ತಕದಲ್ಲಿ ಬರೆಯಿತು.",
    next: "ಈಗ ಪೂರ್ಣ ಸಭೆ ನಡೆಸಿ",
    onAir: "ಪ್ರಸಾರ",
    noVoice: "ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಕನ್ನಡ ಧ್ವನಿ ಇಲ್ಲ, ಆದ್ದರಿಂದ ಇಲ್ಲಿ ಬರಹದಲ್ಲಿ ತೋರಿಸಲಾಗಿದೆ. ಆ್ಯಪ್‌ನಲ್ಲೂ ಹೀಗೆಯೇ ಆಗುತ್ತದೆ.",
  },
  {
    lang: "mr",
    key: "म",
    label: "मराठी",
    font: DEV,
    tag: "mr-IN",
    example: "शंभर बचत, पाचशे हप्ता",
    name: "सुनीता देवी",
    nameLocal: null,
    sav: "बचत",
    inst: "हप्ता",
    yes: "हो, बरोबर",
    no: "नाही",
    unclear: "समजले नाही.",
    sayLike: "असे म्हणा:",
    rejected: "काही जमा झाले नाही. पुन्हा म्हणा.",
    plate: "हिसाब सुनो",
    bookOf: "सुनीता देवी यांची वही",
    entryOf: "सुनीता देवी, आजची नोंद",
    savedLabel: "एकूण बचत",
    loanLeftLabel: "उरलेले कर्ज",
    loanWord: "कर्ज",
    play: "वाचून दाखवा",
    hint: "“वाचून दाखवा” दाबा आणि आजची नोंद ऐका.",
    stamp: "जमा",
    wrote: "त्यांच्या “हो”मुळेच वहीत नोंद झाली.",
    next: "आता पूर्ण बैठक चालवा",
    onAir: "प्रसारण",
    noVoice: "या ब्राउझरमध्ये मराठी आवाज नाही, म्हणून इथे लिहून दाखवले आहे. ॲपमध्येही असेच होते.",
  },
  {
    lang: "bn",
    key: "বা",
    label: "বাংলা",
    font: '"Noto Sans Bengali", sans-serif',
    tag: "bn-IN",
    example: "একশো সঞ্চয়, পাঁচশো কিস্তি",
    name: "সুনীতা দেবী",
    nameLocal: "সুনীতা দেবী",
    sav: "সঞ্চয়",
    inst: "কিস্তি",
    yes: "হ্যাঁ, ঠিক",
    no: "না",
    unclear: "বোঝা গেল না।",
    sayLike: "এভাবে বলুন:",
    rejected: "কিছু জমা হয়নি। আবার বলুন।",
    plate: "HisaabSuno",
    bookOf: "সুনীতা দেবীর খাতা",
    entryOf: "সুনীতা দেবী, আজকের এন্ট্রি",
    savedLabel: "মোট সঞ্চয়",
    loanLeftLabel: "বাকি ঋণ",
    loanWord: "ঋণ",
    play: "পড়ে শোনাও",
    hint: "“পড়ে শোনাও” টিপুন, আজকের এন্ট্রি শুনুন।",
    stamp: "জমা",
    wrote: "শুধু তাঁর “হ্যাঁ”-তেই খাতায় লেখা হল।",
    next: "এবার পুরো মিটিং চালান",
    onAir: "সম্প্রচার",
    noVoice: "এই ব্রাউজারে বাংলা ভয়েস নেই, তাই এখানে লিখে দেখানো হল। অ্যাপেও এমনই হয়।",
  },
  {
    lang: "en",
    key: "EN",
    label: "English",
    font: HIND,
    tag: "en-IN",
    example: "hundred savings five hundred instalment",
    name: "Sunita Devi",
    nameLocal: null,
    sav: "savings",
    inst: "instalment",
    yes: "Yes, correct",
    no: "No",
    unclear: "I didn't catch an amount.",
    sayLike: "Try:",
    rejected: "Nothing saved. Say it again.",
    plate: "HisaabSuno",
    bookOf: "Sunita Devi's book",
    entryOf: "Sunita Devi, today's entry",
    savedLabel: "saved",
    loanLeftLabel: "loan left",
    loanWord: "loan",
    play: "Read it back",
    hint: "Press “Read it back” and hear today's entry.",
    stamp: "Saved",
    wrote: "Only her yes wrote it in the book.",
    next: "Now run a whole meeting",
    onAir: "On air",
    noVoice: "This browser has no English voice installed, so the read-back shows as text. The app falls back the same way.",
  },
];

const START = { savings: 1500, loanLeft: 3500 };

type Phase = "idle" | "reading" | "asked" | "saved" | "unclear" | "rejected";

type SR = {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

const noop = () => () => {};
function hasRecognition() {
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

/** Body text in the band's script: the display face is only for the big line. */
function bodyFont(b: Band) {
  return b.font === DEV ? HIND : b.font;
}

/**
 * The hero set: a front-on transistor radio that is the whole demo. The dial window is the readout
 * (the member's book, the entry being read back, the yes/no keys); the band keys pick the language;
 * the entry field and the play key sit on the cabinet. The real parser and read-back run here.
 */
export function RadioHero() {
  const [band, setBand] = useState(0);
  const [text, setText] = useState(BANDS[0].example);
  const [phase, setPhase] = useState<Phase>("idle");
  const [caption, setCaption] = useState("");
  const [dialLine, setDialLine] = useState("");
  const [book, setBook] = useState(START);
  const [pending, setPending] = useState<{ savings: number; loanLeft: number } | null>(null);
  const canListen = useSyncExternalStore(noop, hasRecognition, () => false);
  const [listening, setListening] = useState(false);
  const [noVoice, setNoVoice] = useState(false);
  const rec = useRef<SR | null>(null);
  const b = BANDS[band];

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const tune = useCallback((i: number) => {
    window.speechSynthesis?.cancel();
    setBand(i);
    setText(BANDS[i].example);
    setPhase("idle");
    setCaption("");
    setDialLine("");
    setPending(null);
  }, []);

  function speak(sentence: string, tag: string, then?: () => void) {
    const s = window.speechSynthesis;
    if (!s) {
      then?.();
      return;
    }
    s.cancel();
    const u = new SpeechSynthesisUtterance(sentence);
    u.lang = tag;
    const v = s.getVoices().find((x) => x.lang.replace("_", "-").toLowerCase().startsWith(tag.slice(0, 2)));
    setNoVoice(!v && tag !== "en-IN");
    if (v) u.voice = v;
    u.rate = 0.95;
    u.onend = () => then?.();
    u.onerror = () => then?.();
    s.speak(u);
  }

  function readBack(input = text) {
    const member: RosterMember = {
      id: 1,
      rollNo: 1,
      nameHi: "सुनीता देवी",
      nameEn: "Sunita Devi",
      nameLocal: b.nameLocal,
      lang: b.lang,
      savings: book.savings,
      loanLeft: book.loanLeft,
      usualInstalment: 500,
    };
    const r = parseUtterance(input, { roster: [member], currentMemberId: 1 });
    const f = { ...EMPTY_FIELDS, ...r.fields };
    if (r.intent !== "entry" || (f.savings === 0 && f.instalment === 0 && f.loanRequest === 0)) {
      window.speechSynthesis?.cancel();
      setPending(null);
      setDialLine("");
      setCaption("");
      setPhase("unclear");
      return;
    }
    const projected = { savings: book.savings + f.savings, loanLeft: Math.max(0, book.loanLeft - f.instalment) };
    const rb = buildReadback({ member, entry: f, projected, warnings: r.warnings });
    const parts = [];
    if (f.savings) parts.push(`₹${formatIndian(f.savings)} ${b.sav}`);
    if (f.instalment) parts.push(`₹${formatIndian(f.instalment)} ${b.inst}`);
    if (f.loanRequest) parts.push(`₹${formatIndian(f.loanRequest)} ${b.loanWord}`);
    setDialLine(parts.join("  ·  "));
    setCaption(rb.text);
    setPending(projected);
    setPhase("reading");
    speak(rb.speech, b.tag, () => setPhase((p) => (p === "reading" ? "asked" : p)));
  }

  function confirm() {
    if (!pending) return;
    window.speechSynthesis?.cancel();
    setBook(pending);
    setPending(null);
    setPhase("saved");
  }

  function reject() {
    window.speechSynthesis?.cancel();
    setPending(null);
    setDialLine("");
    setCaption("");
    setPhase("rejected");
  }

  function listen() {
    const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const C = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!C) return;
    if (listening) {
      rec.current?.stop();
      return;
    }
    const r = new C();
    r.lang = b.tag;
    r.interimResults = false;
    r.onresult = (e) => {
      const t = e.results[0][0].transcript;
      setText(t);
      readBack(t);
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  }

  const entry = phase === "reading" || phase === "asked";
  const lamp = listening ? "rec" : phase === "reading" ? "air" : phase === "saved" ? "saved" : phase === "unclear" ? "rec" : "off";

  return (
    <div className="ab-radio" data-phase={phase} style={{ "--band": band } as CSSProperties}>
      <svg className="ab-handle" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true">
        <path className="ab-handle-strap" d="M26 60 V34 Q26 8 52 8 H348 Q374 8 374 34 V60" vectorEffect="non-scaling-stroke" />
        <path className="ab-handle-shine" d="M40 14 H360" vectorEffect="non-scaling-stroke" />
      </svg>

      <div className="ab-cabinet">
        <div className="ab-face">
          <div className="ab-grille" aria-hidden="true">
            <span className="ab-plate" lang={b.plate === "HisaabSuno" ? "en" : "hi"} data-latin={b.plate === "HisaabSuno" || undefined}>
              {b.plate}
            </span>
          </div>

          <div className="ab-dial">
            <div className="ab-scale" aria-hidden="true">
              {BANDS.map((x, i) => (
                <span key={x.lang} lang={x.lang} data-on={i === band || undefined} style={{ fontFamily: bodyFont(x) }}>
                  {x.label}
                </span>
              ))}
              <i className="ab-tuner" />
            </div>

            <div className="ab-readout" aria-live="polite">
              <p className="ab-who" lang={b.lang} style={{ fontFamily: bodyFont(b) }}>
                <span>{entry ? b.entryOf : b.bookOf}</span>
                <span className="ab-lamp" data-lamp={lamp} aria-hidden="true">
                  {b.onAir}
                </span>
              </p>

              <div className="ab-main">
                {entry ? (
                  <>
                    <p className="ab-line" lang={b.lang} style={b.lang === "en" ? undefined : { fontFamily: b.font }}>
                      {dialLine}
                    </p>
                    <p className="ab-said" lang={b.lang} style={{ fontFamily: bodyFont(b) }}>
                      {caption}
                    </p>
                  </>
                ) : (
                  <p className="ab-book" lang={b.lang} style={{ fontFamily: bodyFont(b) }}>
                    <span>
                      <b>₹{formatIndian(book.savings)}</b>
                      <small>{b.savedLabel}</small>
                    </span>
                    <span>
                      <b>₹{formatIndian(book.loanLeft)}</b>
                      <small>{b.loanLeftLabel}</small>
                    </span>
                    {phase === "saved" && (
                      <span className="ab-stamp">
                        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                          <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        {b.stamp}
                      </span>
                    )}
                  </p>
                )}
              </div>

              <div className="ab-below" lang={b.lang} style={{ fontFamily: bodyFont(b) }}>
                {phase === "idle" && <p>{b.hint}</p>}
                {phase === "saved" && (
                  <p>
                    {b.wrote}{" "}
                    <Link href="/" className="ab-next">
                      {b.next}
                    </Link>
                  </p>
                )}
                {phase === "unclear" && (
                  <p>
                    {b.unclear} {b.sayLike} “{b.example}”
                  </p>
                )}
                {phase === "rejected" && <p>{b.rejected}</p>}
                {noVoice && entry && <p className="ab-novoice">{b.noVoice}</p>}
                {entry && (
                  <div className="ab-confirm">
                    <button type="button" className="ab-yes" onClick={confirm} lang={b.lang} style={{ fontFamily: bodyFont(b) }}>
                      {b.yes}
                    </button>
                    <button type="button" className="ab-no" onClick={reject} lang={b.lang} style={{ fontFamily: bodyFont(b) }}>
                      {b.no}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="ab-bands" role="radiogroup" aria-label="Read-back language">
          {BANDS.map((x, i) => (
            <button key={x.lang} type="button" role="radio" aria-checked={i === band} className="ab-bandkey" onClick={() => tune(i)} lang={x.lang}>
              <span style={{ fontFamily: x.font }}>{x.key}</span>
              <small style={{ fontFamily: bodyFont(x) }}>{x.label}</small>
            </button>
          ))}
        </div>

        <form
          className="ab-entry"
          onSubmit={(e) => {
            e.preventDefault();
            readBack();
          }}
        >
          <label htmlFor="ab-say" className="ab-sr">
            The bookkeeper&apos;s entry
          </label>
          <input id="ab-say" value={text} onChange={(e) => setText(e.target.value)} lang={b.lang} style={{ fontFamily: bodyFont(b) }} autoComplete="off" spellCheck={false} />
          {canListen && (
            <button type="button" className={`ab-mic${listening ? " is-on" : ""}`} onClick={listen} aria-label={listening ? "Stop listening" : "Speak the entry"}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                <rect x="9" y="2.5" width="6" height="12" rx="3" fill="currentColor" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          )}
          <button type="submit" className="ab-play">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M7 4.5v15l12-7.5z" fill="currentColor" />
            </svg>
            <span lang={b.lang} style={{ fontFamily: b.font }}>
              {b.play}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
