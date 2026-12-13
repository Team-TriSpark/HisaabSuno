"use client";

/**
 * The meeting screen. State machine (phase):
 *   idle -> listening -> parsed (card shown) -> readback (TTS) -> awaiting (auto-listen up to 5 s,
 *   buttons always work) -> saved -> next member.
 * Side branches: choose (name or kisht-or-bachat buttons), keypad (after 2 empty or failed
 * recognitions, or on demand). The typed box calls the same handleUtterance() as the microphone,
 * and handleUtterance() calls the same server-side parser that the tests cover.
 *
 * Hands-free mode (one tap for the whole meeting): the app calls the member by name in her language
 * (turnPrompt), listens, reads back, listens for "हाँ", saves, and calls the next member. It pauses itself
 * (never loops) after 2 unclear answers, a silent confirm, a mic failure, a name/category question that
 * needs a tap, or the Stop bar. Same parser, same read-back, same "हाँ" gate: only the mic taps go away.
 */
import Link from "next/link";
import { useOnline } from "@/components/hooks";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { onSpeechStopped } from "@/lib/voice/speech-bus";
import { Bi, Rupees } from "@/components/Bi";
import { nextPendingIndex, stepIndex } from "@/lib/ledger";
import { formatIndian, SPEECH_LANG } from "@/lib/readback";
import { getUiLang, listenLang } from "@/lib/ui-lang";
import { LangSwitch } from "@/components/LangSwitch";
import type { HistoryItem, PreviewResult } from "@/lib/service";
import type { EntryFields, GroupInfo, RosterMember } from "@/lib/types";
import { playSavedTone } from "@/lib/voice/beep";
import { VoiceError } from "@/lib/voice/types";
import { useVoice } from "@/lib/voice/useVoice";
import { EntryCard } from "./EntryCard";
import { ReadbackLine, SavedFlash } from "./Feedback";
import { ReceiptBanner } from "@/components/receipt/ReceiptBanner";
import { receiptLang, receiptSpeech } from "@/lib/receipt";
import { cancelTracked, speakTracked, trackedSupported } from "@/lib/client/speak-tracked";
import { estimateSpeechMs } from "@/lib/client/view";
import { previewLocal } from "@/lib/offline/preview";
import { WhyAsked } from "@/components/meeting/WhyAsked";
import { whyAsked, whyUnclear } from "@/lib/why-asked";
import { mergeQueued } from "@/lib/offline/queue";
import { flushNow, newClientId, queueSave, queuedFor } from "@/lib/offline/sync";
import { OfflineIcon } from "@/components/Icons";
import { sttHints } from "@/lib/voice/hints";
import { Keypad } from "./Keypad";
import { MicButton } from "./MicButton";
import { LangChip } from "@/components/LangChip";
import { Tour } from "@/components/Tour";
import { turnPrompt } from "@/lib/turn-prompt";

type StoredEntry = EntryFields & { memberId: number };
/** callParse throws this when the server no longer has the meeting for this browser (see bookGone). */
const GONE = "meeting gone";

type Phase = "idle" | "working" | "listening" | "parsed" | "readback" | "awaiting" | "choose" | "saving";
type VoiceProblem = null | "unsupported" | "denied" | "nomic" | "network";
type Choice =
  | { kind: "name"; candidates: number[] }
  | { kind: "category"; amount: number; options: Array<"instalment" | "savings" | "interest"> }
  | { kind: "excess"; amount: number; loanLeft: number; toSavings: EntryFields; capped: EntryFields };
interface Status {
  hi: string;
  en: string;
  tone: "info" | "ok" | "warn";
}

const CATEGORY_LABEL: Record<string, { hi: string; en: string }> = {
  instalment: { hi: "किस्त", en: "Instalment" },
  savings: { hi: "बचत", en: "Savings" },
  interest: { hi: "ब्याज", en: "Interest" },
};

const MSG_UNCLEAR = { hi: "आवाज़ साफ़ नहीं आई, दोबारा बोलिए", en: "Could not hear clearly, please say it again" };
/** Heard words, but no name, amount or command in them: the voice was fine, so do not blame it. */
const MSG_NOT_UNDERSTOOD = { hi: "सुन लिया, पर समझ नहीं आया। रकम के साथ दोबारा बोलिए", en: "Heard you, but did not understand. Say it again with the amount" };

interface Props {
  meetingId: number;
  group: GroupInfo;
  members: RosterMember[];
  initialEntries: StoredEntry[];
}

export function MeetingScreen({ meetingId, group, members, initialEntries }: Props) {
  /** meetingId 0 = a meeting started on this phone with no network (/meeting/offline); it gets a real id when it syncs. */
  const onPhone = meetingId <= 0;
  const online = useOnline();
  const summaryHref = onPhone ? "/" : `/meeting/${meetingId}/summary`;
  const router = useRouter();
  const goneRef = useRef(false); // the server lost this demo copy (see bookGone)
  const { voice, label, fellBack, fallbackNote } = useVoice();

  const [entries, setEntries] = useState<StoredEntry[]>(initialEntries);
  const [idx, setIdx] = useState(() => {
    const i = nextPendingIndex(members, initialEntries, -1);
    return i ?? 0;
  });
  const [phase, setPhase] = useState<Phase>("idle");
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [transcript, setTranscript] = useState("");
  /** what the last unclear turn heard ("" = silence); null when the last turn was understood */
  const [unclear, setUnclear] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [status, setStatus] = useState<Status>({
    hi: "सदस्य का नाम बोलना ज़रूरी नहीं",
    en: "Saying the member's name is optional",
    tone: "info",
  });
  const [keypad, setKeypad] = useState(false);
  const [keypadBusy, setKeypadBusy] = useState(false);
  const [keypadError, setKeypadError] = useState(false);
  const [voiceProblem, setVoiceProblem] = useState<VoiceProblem>(null);
  const [allDone, setAllDone] = useState(initialEntries.length >= members.length);
  // after a save: a short window to go back to that member (UI only; a new entry replaces hers)
  const [undoIdx, setUndoIdx] = useState<number | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // read-back highlight: the word being spoken (null = no word boundaries from the engine: show the bar)
  const [rbWord, setRbWord] = useState<number | null>(null);
  const [rbSpeaking, setRbSpeaking] = useState(false);
  // the coin-into-the-box moment after a save
  const [flash, setFlash] = useState<{ name: { hi: string; en: string }; from: number; to: number; key: number } | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashSeq = useRef(0);
  /** receipt of the entry just confirmed; code null = saved on the phone, number comes after sync */
  const [receipt, setReceipt] = useState<{ code: string | null; name: { hi: string; en: string }; key: number } | null>(null);
  const receiptTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // the parse ran in the browser (no network): say so beside the slip
  const [localParse, setLocalParse] = useState(false);

  // Mirrors for async code that must see the latest values.
  const idxRef = useRef(idx);
  const entriesRef = useRef(entries);
  const previewRef = useRef<PreviewResult | null>(null);
  const historyRef = useRef<HistoryItem[]>([]);
  const failuresRef = useRef(0);
  const runRef = useRef(0);
  const usedVoiceRef = useRef(false);
  const phaseRef = useRef<Phase>("idle");
  // hands-free meeting: the app calls each member in turn (see the header comment)
  const [auto, setAuto] = useState(false);
  const autoRef = useRef(false);
  const setAutoBoth = (on: boolean) => {
    autoRef.current = on;
    setAuto(on);
  };

  const setPhaseBoth = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const setIdxBoth = (i: number) => {
    idxRef.current = i;
    setIdx(i);
  };
  const setPreviewBoth = (p: PreviewResult | null) => {
    previewRef.current = p;
    setPreview(p);
  };

  // entries saved on this phone while offline (waiting to sync) count as done on the roll
  useEffect(() => {
    let alive = true;
    void queuedFor(meetingId).then((q) => {
      if (!alive || !q.length) return;
      const merged = mergeQueued(entriesRef.current, q, meetingId) as StoredEntry[];
      entriesRef.current = merged;
      setEntries(merged);
      if (merged.length >= members.length) setAllDone(true);
    });
    return () => {
      alive = false;
    };
  }, [meetingId, members.length]);

  /** Stop every voice that may be speaking (engine and the tracked read-back). */
  const stopSpeech = () => {
    voice.current.output.cancel();
    cancelTracked();
  };

  // The Stop bar (or Esc, language switch, leaving the page) stopped the speech: a flow that was waiting on the
  // read-back must not go on to open the microphone.
  useEffect(
    () =>
      onSpeechStopped(() => {
        runRef.current++;
        voice.current.input.abort();
        if (autoRef.current) setAutoBoth(false);
        if (phaseRef.current === "listening" || phaseRef.current === "working" || phaseRef.current === "readback") {
          setPhaseBoth(previewRef.current ? "awaiting" : "idle");
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // A language switch: rebuild the draft read-back text in the new language (no speech).
  useEffect(() => {
    let last = getUiLang();
    const mo = new MutationObserver(() => {
      const now = getUiLang();
      if (now === last) return;
      last = now;
      const p = previewRef.current;
      if (!p?.fields || p.memberId === null || !p.readback) return;
      const draftId = p.memberId;
      void callParse({ memberId: draftId, fields: p.fields })
        .then((res) => {
          const cur = previewRef.current;
          if (cur && cur.memberId === draftId && res.readback) setPreviewBoth({ ...cur, readback: res.readback });
        })
        .catch(() => {});
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-ui"] });
    return () => mo.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Speak the read-back; highlight words where the engine reports them. */
  async function sayReadback(rb: { speech: string; lang: keyof typeof SPEECH_LANG }) {
    setRbWord(null);
    setRbSpeaking(true);
    try {
      if (voice.current.label === "browser" && trackedSupported()) await speakTracked(rb.speech, SPEECH_LANG[rb.lang], setRbWord);
      else await say(rb.speech, SPEECH_LANG[rb.lang]);
    } catch {
      /* the sentence is on screen */
    } finally {
      setRbSpeaking(false);
    }
  }

  const current = members[idx];
  const announce = (hi: string, en: string, tone: Status["tone"] = "info") => setStatus({ hi, en, tone });

  // Hydration-safe "this browser has no Web Speech": false on the server, real value on the client.
  const unsupportedBrowser = useSyncExternalStore(
    () => () => {},
    () => !voice.current.input.isSupported(),
    () => false,
  );
  const problem: VoiceProblem = voiceProblem ?? (unsupportedBrowser ? "unsupported" : null);
  // screen language, hydration-safe; follows the switch (it changes <html data-ui>)
  const uiEn = useSyncExternalStore(
    (cb) => {
      const mo = new MutationObserver(cb);
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-ui"] });
      return () => mo.disconnect();
    },
    () => getUiLang() === "en",
    () => false,
  );

  /** Speak the line in the screen language: Hindi (hi-IN) or, on the English screen, English (en-IN). */
  async function sayBi(hi: string, en: string) {
    if (getUiLang() === "en") await say(en, "en-IN");
    else await say(hi);
  }

  async function say(text: string, tag = "hi-IN") {
    try {
      await voice.current.output.speak(text, tag);
    } catch {
      /* speaking must never block the meeting; the text is on screen */
    }
  }

  /** One listening round. Returns the transcript, "" for silence, null when the mic itself failed. */
  async function listenOnce(maxMs: number): Promise<string | null> {
    try {
      setPhaseBoth("listening");
      setTranscript("");
      // hints: the roster names and money words, so the engine hears "सुनैना" and "किश्त", not look-alikes
      const text = await voice.current.input.listen({
        lang: listenLang(getUiLang()),
        onInterim: setTranscript,
        maxMs,
        hints: sttHints(members),
        onRecorded: () => setPhaseBoth("working"),
      });
      setVoiceProblem(null);
      return text;
    } catch (e) {
      const code = e instanceof VoiceError ? e.code : "unknown";
      if (code === "not-allowed") setVoiceProblem("denied");
      else if (code === "audio-capture") setVoiceProblem("nomic");
      else if (code === "unsupported") setVoiceProblem("unsupported");
      else setVoiceProblem("network");
      return null;
    }
  }

  const resetDraft = () => {
    setPreviewBoth(null);
    historyRef.current = [];
    setChoice(null);
    setTranscript("");
  };

  /**
   * The server parser; when it cannot be reached (offline, or a 5xx), the same pure parser runs here on the
   * roster this screen already holds, and the read-back and "हाँ" confirm still guard the save.
   */
  async function callParse(body: { memberId: number; text?: string; base?: Partial<EntryFields>; fields?: Partial<EntryFields> }): Promise<PreviewResult> {
    const input = { ...body, uiLang: getUiLang() };
    const local = () => {
      setLocalParse(true);
      return previewLocal({ group, members, entries: entriesRef.current }, input);
    };
    if (onPhone || (typeof navigator !== "undefined" && navigator.onLine === false)) return local();
    let r: Response;
    try {
      r = await fetch(`/api/meetings/${meetingId}/parse`, { method: "POST", body: JSON.stringify(input) });
    } catch {
      return local();
    }
    if (r.status >= 500 || r.status === 0) return local();
    if (r.status === 404) throw new Error(GONE);
    const j = await r.json();
    if (!r.ok) throw new Error(j.error ?? "parse failed");
    setLocalParse(false);
    return j as PreviewResult;
  }

  /**
   * The server no longer has this meeting for this browser. Demo copies live on the free server's disk, so a restart
   * (a deploy, or waking from sleep) wipes them; home makes a fresh copy. Say so plainly and go there, instead of a
   * vague "something went wrong" on every try. Real groups are in Turso and do not vanish.
   */
  function bookGone() {
    if (goneRef.current) return;
    goneRef.current = true;
    announce(
      "यह डेमो कॉपी सर्वर रीस्टार्ट होने से मिट गई। नई कॉपी खोल रहे हैं…",
      "This demo copy was cleared when the server restarted. Opening a fresh copy…",
      "warn",
    );
    setTimeout(() => router.replace("/"), 2500);
  }

  async function registerFailure(heard = "") {
    setUnclear(heard);
    failuresRef.current += 1;
    setPhaseBoth(previewRef.current ? "awaiting" : "idle");
    const msg = heard.trim() ? MSG_NOT_UNDERSTOOD : MSG_UNCLEAR;
    announce(msg.hi, msg.en, "warn");
    if (failuresRef.current >= 2) {
      if (autoRef.current) pauseAuto();
      setKeypad(true);
      announce("कीपैड खुल गया है, रकम भरिए", "Keypad opened: type the amounts", "warn");
    }
    const run = runRef.current;
    await sayBi(msg.hi, msg.en);
    // hands-free: she was just asked to say it again, so listen again (the 2nd failure paused above)
    if (autoRef.current && run === runRef.current) await autoTurn(run, false);
  }

  // ---- hands-free meeting ------------------------------------------------------------------------------

  /** Stop calling members. Nothing in progress is lost: a draft stays on screen with its buttons. */
  function pauseAuto() {
    setAutoBoth(false);
    announce("हैंड्स-फ़्री रुका। माइक दबाइए या फिर से शुरू कीजिए", "Hands-free paused. Tap the mic, or start hands-free again", "warn");
  }

  /**
   * One turn: call the current member by name in her language (when `ask`), listen, and hand her answer to the
   * same handleUtterance() the mic uses. The read-back, the "हाँ" and the save then run as usual; afterSave()
   * calls the next turn.
   */
  async function autoTurn(run: number, ask: boolean) {
    if (!autoRef.current || run !== runRef.current) return;
    const m = members[idxRef.current];
    if (ask) {
      const p = turnPrompt(m);
      announce(`${m.nameHi} की बारी`, `${m.nameEn}'s turn`, "info");
      await say(p.text, SPEECH_LANG[p.lang]);
      if (!autoRef.current || run !== runRef.current) return;
    }
    const text = await listenOnce(10000);
    if (!autoRef.current || run !== runRef.current) return;
    setPhaseBoth(previewRef.current ? "awaiting" : "idle");
    if (text === null) {
      pauseAuto();
      return;
    }
    await handleUtterance(text, "voice");
  }

  function startAuto() {
    if (allDone) return;
    setAutoBoth(true);
    failuresRef.current = 0;
    usedVoiceRef.current = true;
    const run = ++runRef.current;
    stopSpeech();
    voice.current.input.abort();
    const p = previewRef.current;
    if (p?.readback && p.memberId === members[idxRef.current].id) {
      // a draft is waiting: ask for her yes instead of starting her turn again
      void (async () => {
        await sayBi("सही है? हाँ या नहीं बोलिए", "Is it right? Say yes or no");
        await autoTurn(run, false);
      })();
      return;
    }
    resetDraft();
    void autoTurn(run, true);
  }

  /** Name, kisht-or-bachat, read-back, then auto-listen for the confirmation. */
  async function presentDraft(res: PreviewResult, item: HistoryItem, run: number) {
    failuresRef.current = 0;
    // she named another member: highlight her
    if (res.memberId !== null && res.memberId !== members[idxRef.current].id) {
      const i = members.findIndex((m) => m.id === res.memberId);
      if (i >= 0) {
        historyRef.current = [];
        setIdxBoth(i);
      }
    }
    historyRef.current = [...historyRef.current, item];
    setPreviewBoth(res);
    setChoice(null);
    setKeypad(false);

    if (res.needs === "name") {
      const cands = res.parse?.nameMatch.candidates ?? [];
      setChoice({ kind: "name", candidates: cands });
      setPhaseBoth("choose");
      const names = cands.map((id) => members.find((m) => m.id === id)?.nameHi.split(" ")[0]).join(" या ");
      const namesEn = cands.map((id) => members.find((m) => m.id === id)?.nameEn.split(" ")[0]).join(" or ");
      announce(`${names}?`, `${namesEn}? Tap a name`, "warn");
      await sayBi(`${names}?`, `${namesEn}?`);
      return;
    }
    if (res.needs === "amount-category" && res.parse?.ambiguousAmount) {
      const a = res.parse.ambiguousAmount;
      setChoice({ kind: "category", amount: a.amount, options: a.options as Array<"instalment" | "savings" | "interest"> });
      setPhaseBoth("choose");
      const q = `${a.options.map((o) => CATEGORY_LABEL[o].hi).join(" है या ")} है?`;
      const qEn = `${a.options.map((o) => CATEGORY_LABEL[o].en.toLowerCase()).join(" or ")}?`;
      announce(q, `₹${formatIndian(a.amount)}: ${qEn} Tap one`, "warn");
      await sayBi(`${a.amount} रुपये, ${q}`, `${a.amount} rupees, ${qEn}`);
      return;
    }
    if (res.needs === "excess-instalment" && res.excess) {
      const x = res.excess;
      setChoice({ kind: "excess", amount: x.amount, loanLeft: x.loanLeft, toSavings: x.toSavings, capped: x.capped });
      setPhaseBoth("choose");
      const q = `₹${formatIndian(x.amount)} ज़्यादा है। बचत में डालें या किस्त ${formatIndian(x.loanLeft)} करें?`;
      const qEn = `${x.amount} rupees more than the loan left. Put it in savings, or make the instalment ${x.loanLeft} rupees?`;
      announce(q, `₹${formatIndian(x.amount)} more than the loan left. Put it in savings, or make the instalment ₹${formatIndian(x.loanLeft)}?`, "warn");
      await sayBi(q, qEn);
      return;
    }
    if (!res.readback || !res.member) return;

    setPhaseBoth("parsed");
    announce("पढ़कर सुना रहे हैं, फिर 'हाँ' बोलिए", "Reading it back. Then say yes (or haan) to confirm", "info");
    setPhaseBoth("readback");
    await sayReadback(res.readback);
    if (run !== runRef.current) return;
    setPhaseBoth("awaiting");
    announce("सही है? 'हाँ' बोलिए, या 'नहीं, किस्त 400' जैसे सुधारिए", "Correct? Say yes, or fix it: no, instalment 400", "info");

    // listen for up to 5 s, but only when she is using the microphone
    if (usedVoiceRef.current && voice.current.input.isSupported()) {
      let text = await listenOnce(5000);
      if (run !== runRef.current) return;
      if (!text && autoRef.current) {
        // hands-free: one more ask, then pause. A silent room never saves anything.
        setPhaseBoth("awaiting");
        await sayBi("सही है? हाँ या नहीं बोलिए", "Is it right? Say yes or no");
        if (run !== runRef.current) return;
        text = await listenOnce(6000);
        if (run !== runRef.current) return;
        if (!text) pauseAuto();
      }
      setPhaseBoth("awaiting");
      if (text) await handleUtterance(text, "voice");
    }
  }

  async function handleUtterance(raw: string, source: "voice" | "typed") {
    const text = raw.trim();
    const run = runRef.current;
    usedVoiceRef.current = source === "voice";
    setUnclear(null);
    if (!text) return registerFailure();
    setTranscript(text);
    const cur = members[idxRef.current];
    const draft = previewRef.current;
    let res: PreviewResult;
    try {
      res = await callParse({ memberId: cur.id, text, base: draft && draft.memberId === cur.id ? draft.fields ?? undefined : undefined });
    } catch (e) {
      if (e instanceof Error && e.message === GONE) return bookGone();
      announce("कुछ गड़बड़ हुई, दोबारा कोशिश कीजिए", "Something went wrong, try again", "warn");
      setPhaseBoth(previewRef.current ? "awaiting" : "idle");
      return;
    }
    if (run !== runRef.current) return;
    const intent = res.parse?.intent;

    if (intent === "command") return runCommand(res.parse!.command!);
    if (intent === "confirm") {
      if (draft?.fields && draft.readback) return saveDraft();
      announce("पहले एंट्री बोलिए", "Speak an entry first", "warn");
      setPhaseBoth("idle");
      if (autoRef.current) return autoTurn(run, true); // hands-free: ask her turn again
      return;
    }
    if (intent === "reject" && !res.fields) {
      if (draft) return askCorrection();
      announce("ठीक है, एंट्री बोलिए", "OK, speak the entry", "info");
      setPhaseBoth("idle");
      if (autoRef.current) return autoTurn(run, true);
      return;
    }
    if (!res.fields && !res.needs) return registerFailure(text); // empty / unknown / confirm-less chatter

    void source;
    await presentDraft(res, { transcript: text, fields: res.parse?.fields, kind: source === "voice" ? "spoken" : "typed" }, run);
  }

  function runCommand(cmd: "next" | "back" | "end") {
    runRef.current++;
    stopSpeech();
    if (cmd === "end") {
      setAutoBoth(false);
      router.push(summaryHref);
      return;
    }
    const n = stepIndex(members.length, idxRef.current, cmd === "next" ? 1 : -1);
    resetDraft();
    setPhaseBoth("idle");
    if (n === idxRef.current) {
      announce(cmd === "next" ? "यह आखिरी सदस्य है" : "यह पहली सदस्य है", cmd === "next" ? "This is the last member" : "This is the first member", "warn");
      if (autoRef.current) pauseAuto();
      return;
    }
    setIdxBoth(n);
    announce(`${members[n].nameHi}`, members[n].nameEn, "info");
    if (autoRef.current) void autoTurn(runRef.current, true);
  }

  async function askCorrection() {
    const run = ++runRef.current;
    stopSpeech();
    setPhaseBoth("awaiting");
    announce("ठीक है, जो गलत है वो बोलिए", "OK, say what is wrong, e.g. instalment 400", "info");
    await sayBi("ठीक है, जो गलत है वो बोलिए", "OK, say what is wrong");
    if (run !== runRef.current) return;
    if (voice.current.input.isSupported() && !problem) {
      const text = await listenOnce(8000);
      if (run !== runRef.current) return;
      setPhaseBoth("awaiting");
      if (text) await handleUtterance(text, "voice");
    }
  }

  async function saveDraft() {
    const p = previewRef.current;
    if (!p?.fields || p.memberId === null) return;
    runRef.current++;
    stopSpeech();
    voice.current.input.abort();
    setPhaseBoth("saving");
    const clientId = newClientId();
    const memberId = p.memberId;
    const payload = { memberId, fields: p.fields, history: historyRef.current };
    /** No network (or the server is down): keep the confirmed entry on the phone, send it later. */
    const saveOnPhone = async () => {
      await queueSave({ meetingId, ...payload, label: members.find((m) => m.id === memberId)?.nameHi, labelEn: members.find((m) => m.id === memberId)?.nameEn }, clientId);
      const saved = mergeQueued(entriesRef.current, [{ ...payload, meetingId, clientId, createdAt: Date.now(), status: "waiting", attempts: 0 }], meetingId) as StoredEntry[];
      afterSave(p, saved, true);
    };
    if (onPhone || (typeof navigator !== "undefined" && navigator.onLine === false)) return saveOnPhone();
    try {
      let r: Response;
      try {
        r = await fetch(`/api/meetings/${meetingId}/entries`, {
          method: "POST",
          body: JSON.stringify({ ...payload, clientId }),
        });
      } catch {
        return saveOnPhone();
      }
      if (r.status >= 500) return saveOnPhone();
      if (r.status === 404) {
        setPhaseBoth("awaiting");
        return bookGone();
      }
      const j = await r.json();
      if (!r.ok) {
        const overLoan = r.status === 400 && /instalment/i.test(String(j.error ?? ""));
        setPhaseBoth("awaiting");
        if (overLoan) {
          announce("किस्त बाकी लोन से ज़्यादा है, सेव नहीं हुआ। सुधारिए", "Instalment is more than the loan left. Not saved: correct it", "warn");
          await sayBi("किस्त बाकी लोन से ज़्यादा है, सेव नहीं हुआ। सुधारिए", "The instalment is more than the loan left. Not saved, please correct it.");
        } else {
          announce("सेव नहीं हो पाया, दोबारा दबाइए", "Could not save, tap again", "warn");
        }
        return;
      }
      // anything saved on this phone earlier goes now too, while the network is up
      void flushNow();
      afterSave(p, j.entries as StoredEntry[], false, typeof j.receipt === "string" ? j.receipt : null);
    } catch {
      setPhaseBoth("awaiting");
      announce("सेव नहीं हो पाया, दोबारा दबाइए", "Could not save, tap again", "warn");
    }
  }

  function afterSave(p: PreviewResult, saved: StoredEntry[], onPhone: boolean, receiptCode: string | null = null) {
    {
      entriesRef.current = saved;
      setEntries(saved);
      playSavedTone();
      const who = members.find((m) => m.id === p.memberId)!;
      resetDraft();
      setPhaseBoth("idle");
      if (onPhone) announce(`${who.nameHi}: फ़ोन में सेव, इंटरनेट आने पर भेज देंगे`, `${who.nameEn}: saved on this phone, will sync when online`, "ok");
      else announce(`${who.nameHi} की एंट्री सेव हो गई`, `${who.nameEn}: saved`, "ok");
      if (receiptTimer.current) clearTimeout(receiptTimer.current);
      setReceipt({ code: receiptCode, name: { hi: who.nameHi, en: who.nameEn }, key: ++flashSeq.current });
      receiptTimer.current = setTimeout(() => setReceipt(null), receiptCode ? 12000 : 6000);
      // the receipt is spoken in her own language after the confirmation (digits in groups of three)
      const receiptSaid = receiptCode ? say(receiptSpeech(receiptCode, receiptLang(who.lang)), SPEECH_LANG[receiptLang(who.lang)]) : Promise.resolve();
      if (!p.fields?.absent) {
        if (flashTimer.current) clearTimeout(flashTimer.current);
        setFlash({ name: { hi: who.nameHi, en: who.nameEn }, from: who.savings, to: p.projected?.savings ?? who.savings, key: ++flashSeq.current });
        flashTimer.current = setTimeout(() => setFlash(null), 2600);
      }
      const savedIdx = members.findIndex((m) => m.id === p.memberId);
      if (undoTimer.current) clearTimeout(undoTimer.current);
      setUndoIdx(savedIdx);
      undoTimer.current = setTimeout(() => setUndoIdx(null), 8000);
      const savedForCurrent = p.memberId === members[idxRef.current].id;
      const n = nextPendingIndex(members, saved, savedForCurrent ? idxRef.current : -1);
      if (n === null) {
        setAllDone(true);
        announce("सबकी एंट्री हो गई, अब कुल हिसाब देखिए", "All members done. Open the summary", "ok");
      } else if (savedForCurrent || members[idxRef.current] === undefined) {
        setIdxBoth(n);
      }
      // hands-free: after her receipt, call the next member; when everyone is done, go to the cash count
      if (autoRef.current) {
        const run = runRef.current;
        void receiptSaid.then(async () => {
          if (!autoRef.current || run !== runRef.current) return;
          if (n === null) {
            setAutoBoth(false);
            await sayBi("सबकी एंट्री हो गई। अब कुल हिसाब और कैश की गिनती।", "Everyone is done. Now the totals and the cash count.");
            if (run === runRef.current) router.push(summaryHref);
            return;
          }
          await autoTurn(run, true);
        });
      }
    }
  }

  // ---- handlers for the buttons ------------------------------------------------------------------------

  async function onMic() {
    if (phaseRef.current === "listening") {
      voice.current.input.stop();
      return;
    }
    if (phaseRef.current === "working") return; // her words are already on the way; a tap would drop them
    if (autoRef.current) setAutoBoth(false); // a tap on the mic takes the meeting back by hand
    const run = ++runRef.current;
    stopSpeech();
    const text = await listenOnce(12000);
    if (run !== runRef.current) return;
    setPhaseBoth(previewRef.current ? "awaiting" : "idle");
    if (text === null) {
      announce("माइक नहीं चला। नीचे टाइप कीजिए या कीपैड इस्तेमाल कीजिए", "Microphone failed. Type below or use the keypad", "warn");
      return;
    }
    await handleUtterance(text, "voice");
  }

  async function onTypedSubmit(e: React.FormEvent) {
    e.preventDefault();
    const t = typed.trim();
    if (!t) return;
    setTyped("");
    runRef.current++;
    stopSpeech();
    voice.current.input.abort();
    await handleUtterance(t, "typed");
  }

  async function onChoose(pick: number | string) {
    const p = previewRef.current;
    if (!p || !choice) return;
    const run = ++runRef.current;
    let res: PreviewResult;
    try {
      if (choice.kind === "name") {
        res = await callParse({ memberId: Number(pick), fields: p.fields ?? undefined });
      } else if (choice.kind === "excess") {
        res = await callParse({ memberId: members[idxRef.current].id, fields: pick === "toSavings" ? choice.toSavings : choice.capped });
      } else {
        res = await callParse({ memberId: members[idxRef.current].id, fields: { ...p.fields, [pick as string]: choice.amount } });
      }
    } catch (e) {
      if (e instanceof Error && e.message === GONE) return bookGone();
      announce("कुछ गड़बड़ हुई", "Something went wrong", "warn");
      return;
    }
    await presentDraft(res, { transcript: `[choice] ${pick}`, fields: res.fields ?? undefined, kind: "choice" }, run);
  }

  async function onKeypad(fields: Partial<EntryFields>) {
    if (keypadBusy) return;
    const run = ++runRef.current;
    usedVoiceRef.current = false;
    stopSpeech();
    setKeypadBusy(true);
    setKeypadError(false);
    let res: PreviewResult;
    try {
      res = await callParse({ memberId: members[idxRef.current].id, fields });
    } catch (e) {
      setKeypadBusy(false);
      if (e instanceof Error && e.message === GONE) {
        setKeypad(false);
        return bookGone();
      }
      setKeypadError(true);
      announce("कुछ गड़बड़ हुई", "Something went wrong", "warn");
      setKeypadBusy(false);
      return;
    }
    setKeypadBusy(false);
    setKeypad(false);
    await presentDraft(res, { transcript: "[keypad]", fields, kind: "keypad" }, run);
  }

  function selectMember(i: number) {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndoIdx(null);
    runRef.current++;
    stopSpeech();
    voice.current.input.abort();
    resetDraft();
    setPhaseBoth("idle");
    setIdxBoth(i);
    announce(members[i].nameHi, members[i].nameEn, "info");
    if (autoRef.current) void autoTurn(runRef.current, true); // hands-free: call the member she tapped
  }

  const engineName = label === "sarvam" ? "Sarvam" : label === "wispr" ? "Wispr Flow" : "Browser (free)";
  const done = entries.length;
  const byId = new Map(entries.map((e) => [e.memberId, e]));
  const awaiting = phase === "awaiting" || phase === "readback" || phase === "parsed";
  const canConfirm = awaiting && !!preview?.readback;
  const draftForCurrent = preview && (preview.memberId === current.id || preview.memberId === null) ? preview : null;

  const hasDraft = !!draftForCurrent?.fields || (!!choice && phase === "choose");
  const currentEntry = byId.get(current.id);
  const voiceLines = (
    <>
      <p className="mtg-transcript">
        {transcript ? (
          `“${transcript}”`
        ) : (
          <Bi className="hint" hi={<>उदाहरण: &ldquo;सौ बचत पाँच सौ किस्त&rdquo;</>} en={<>Try: &ldquo;100 savings 500 instalment&rdquo;</>} />
        )}
      </p>
      <p role="status" aria-live="polite" className="mtg-status" data-tone={status.tone}>
        <Bi hi={status.hi} en={status.en} />
      </p>
      {receipt && <ReceiptBanner code={receipt.code} name={receipt.name} />}
      {flash && <SavedFlash name={flash.name} from={flash.from} to={flash.to} flashKey={flash.key} />}
      {undoIdx !== null && (
        <button type="button" className="mtg-undo" onClick={() => selectMember(undoIdx)}>
          <Bi hi={`सुधारें: ${members[undoIdx]?.nameHi ?? ""} फिर से`} en={`Undo: re-enter ${members[undoIdx]?.nameEn ?? ""}`} />
        </button>
      )}
    </>
  );

  return (
    <div className="mtg">
      <header className="mtg-bar mtg-bar--meeting">
        <Link href="/" aria-label="होम / Home" className="mtg-back">
          ←
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h1 className="truncate !text-lg text-green-dark">
              <Bi hi="मीटिंग" en={<><span className="hi-only">{group.name}</span><span className="en-only">Meeting</span></>} />
            </h1>
            <span className="font-display text-lg font-bold tabular-nums text-green-dark">
              {done}/{members.length}
            </span>
          </div>
        </div>
        <Link href={summaryHref} data-tour="m-summary" className={allDone ? "btn btn-primary on-dark !min-h-12 !px-4 text-sm" : "mtg-textlink text-sm"}>
          <Bi hi="कुल हिसाब" en="Summary" />
        </Link>
        <LangSwitch />
        <div className="mtg-progress" role="progressbar" aria-label="एंट्री पूरी / Entries done" aria-valuemin={0} aria-valuemax={members.length} aria-valuenow={done}>
          <span style={{ transform: `scaleX(${done / members.length})` }} />
        </div>
      </header>

      {/* banners */}
      {problem && (
        <div role="alert" className="mtg-notice">
          {problem === "unsupported" && (
            <Bi hi="इस ब्राउज़र में बोलकर एंट्री नहीं हो सकती। Chrome या Edge में खोलिए। अभी नीचे टाइप कीजिए या कीपैड इस्तेमाल कीजिए।" en="Voice input is not available in this browser (use Chrome or Edge). Type the phrase or use the keypad." />
          )}
          {problem === "denied" && (
            <Bi hi="माइक की अनुमति नहीं मिली। ब्राउज़र में माइक की अनुमति दीजिए। तब तक टाइप कीजिए या कीपैड इस्तेमाल कीजिए।" en="Microphone permission was denied. Allow it in the browser, or type / use the keypad." />
          )}
          {problem === "nomic" && (
            <Bi hi="माइक नहीं मिला। टाइप कीजिए या कीपैड इस्तेमाल कीजिए।" en="No microphone found. Type or use the keypad." />
          )}
          {problem === "network" && (
            <Bi hi="आवाज़ पहचान सेवा तक नहीं पहुँच पाए। टाइप कीजिए या कीपैड इस्तेमाल कीजिए।" en="Speech recognition service unreachable. Type or use the keypad." />
          )}
        </div>
      )}
      {fellBack && (
        <div role="status" className="mtg-notice mtg-notice--quiet">
          <Bi hi="आवाज़ सेवा उपलब्ध नहीं, दूसरी आवाज़ इस्तेमाल हो रही है" en={fallbackNote ?? "Voice service unavailable, using another voice"} />
        </div>
      )}

      <div className="mtg-body">
        <div className="mtg-work">
          {/* current member: her line in the book */}
          <section className="mtg-member" aria-label="Current member" data-tour="m-member">
            <span className="mtg-roll" aria-label={`क्र. ${current.rollNo}`}>
              {current.rollNo}
            </span>
            <div className="min-w-0">
              <h2 className="mtg-name truncate">
                <span className="hi">{current.nameHi}</span>
                <span className="en-only" lang="en">{current.nameEn}</span>
              </h2>
              <div className="mtg-name-en hi-only">{current.nameEn}</div>
              {currentEntry && (
                <span className="mtg-state">
                  {currentEntry.absent ? <Bi hi="अनुपस्थित" en="Absent" /> : <Bi hi="दर्ज ✓" en="Entered ✓" />}
                </span>
              )}
            </div>
            <dl className="mtg-balances">
              <div>
                <dt>
                  <Bi hi="बचत" en="Savings" />
                </dt>
                <dd className="text-green-deep">
                  <Rupees n={current.savings} />
                </dd>
              </div>
              <div>
                <dt>
                  <Bi hi="बाकी लोन" en="Loan left" />
                </dt>
                <dd className="text-warn">
                  <Rupees n={current.loanLeft} />
                </dd>
              </div>
              <div>
                <dt>
                  <Bi hi="आम किस्त" en="Usual instalment" />
                </dt>
                <dd>
                  <Rupees n={current.usualInstalment} />
                </dd>
              </div>
            </dl>
          </section>

          <div className={`mtg-stage${hasDraft ? " has-draft" : ""}`}>
            {/* what she said (placed first by CSS), the slip, then the confirm pair */}
            {draftForCurrent?.fields && !(phase === "choose" && choice?.kind === "category") && (
              <EntryCard
                preview={draftForCurrent}
                readbackSlot={
                  draftForCurrent.readback ? (
                    <ReadbackLine
                      text={draftForCurrent.readback.text}
                      lang={draftForCurrent.readback.lang}
                      word={rbWord}
                      speaking={rbSpeaking}
                      estMs={estimateSpeechMs(draftForCurrent.readback.speech)}
                    />
                  ) : undefined
                }
              />
            )}
            {localParse && hasDraft && (
              <p className="mtg-notice mtg-notice--quiet local-note">
                <OfflineIcon size={18} />
                <Bi hi="इंटरनेट नहीं: फ़ोन पर ही समझा। सुनकर 'हाँ' दबाइए, एंट्री फ़ोन में रहेगी।" en="No internet: understood on this phone. Check the read-back and confirm; it stays on the phone until online." />
              </p>
            )}

            {/* choices */}
            {choice && phase === "choose" && (
              <section className="choose" aria-label="Choose">
                {choice.kind === "name" ? (
                  <>
                    <p className="choose-q">
                      <Bi hi="किसकी एंट्री है?" en="Whose entry is this?" />
                    </p>
                    <div className="choose-grid">
                      {choice.candidates.map((id) => {
                        const m = members.find((x) => x.id === id)!;
                        return (
                          <button type="button" key={id} onClick={() => onChoose(id)} className="btn btn-accent">
                            <span className="font-display text-2xl hi">{m.nameHi.split(" ")[0]}</span>
                            <span className="font-display text-2xl en-only" lang="en">{m.nameEn.split(" ")[0]}</span>
                            <span className="text-sm font-normal hi-only" lang="en">{m.nameEn}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : choice.kind === "excess" ? (
                  <>
                    <p className="choose-q">
                      <Bi
                        hi={<><Rupees n={choice.amount} /> ज़्यादा है। बचत में डालें या किस्त <Rupees n={choice.loanLeft} /> करें?</>}
                        en={<><span className="en-only"><Rupees n={choice.amount} /></span> is more than the loan left. Savings, or a smaller instalment?</>}
                      />
                    </p>
                    <div className="choose-grid">
                      <button type="button" onClick={() => onChoose("toSavings")} className="btn btn-accent">
                        <span className="font-display text-lg hi">
                          <Rupees n={choice.amount} /> बचत में डालें
                        </span>
                        <span className="text-sm font-normal choice-sub" lang="en">
                          Put ₹{formatIndian(choice.amount)} in savings
                        </span>
                      </button>
                      <button type="button" onClick={() => onChoose("capped")} className="btn btn-accent">
                        <span className="font-display text-lg hi">
                          किस्त <Rupees n={choice.loanLeft} /> करें
                        </span>
                        <span className="text-sm font-normal choice-sub" lang="en">
                          Make the instalment ₹{formatIndian(choice.loanLeft)}
                        </span>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="choose-q">
                      <Bi hi={<><Rupees n={choice.amount} />: किस्त है या बचत?</>} en={<><span className="en-only"><Rupees n={choice.amount} /></span>: instalment or savings?</>} />
                    </p>
                    <div className="choose-grid">
                      {choice.options.map((o) => (
                        <button type="button" key={o} onClick={() => onChoose(o)} className="btn btn-accent">
                          <span className="font-display text-2xl hi">{CATEGORY_LABEL[o].hi}</span>
                          <span className="text-sm font-normal choice-sub" lang="en">{CATEGORY_LABEL[o].en}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {preview && <WhyAsked lines={whyAsked(preview, members)} />}
              </section>
            )}
            {unclear !== null && <WhyAsked lines={[whyUnclear(unclear)]} />}

            {/* one live region, never remounted: CSS moves it under the mic when no draft shows */}
            <div className="mtg-heard" data-tour="m-readback">{voiceLines}</div>

            {canConfirm && (
              <div className="confirm">
                <button type="button" onClick={askCorrection} className="btn btn-reject">
                  <span className="confirm-mark" aria-hidden>
                    ✗
                  </span>
                  <Bi hi="नहीं, सुधारें" en="No, fix it" />
                </button>
                <button type="button" onClick={saveDraft} className="btn btn-primary on-dark">
                  <span className="confirm-mark" aria-hidden>
                    ✓
                  </span>
                  <Bi hi="हाँ, सही है" en="Yes, save" />
                </button>
              </div>
            )}

            {/* mic */}
            <section className="mtg-mic" data-tour="m-mic">
              {!online && (
                <p className="well well--warn mb-3 w-full max-w-md text-base font-semibold" role="status">
                  <Bi
                    hi="नेट नहीं है: नीचे टाइप करें या कीपैड से रकम डालें। पढ़कर सुनाना, 'हाँ' और सेव, सब चलता है।"
                    en="No internet: type below or use the keypad. Read-back, 'yes' and saving all still work."
                  />
                </p>
              )}
              {onPhone && (
                <p className="mb-3 w-full max-w-md text-sm text-muted">
                  <Bi
                    hi="यह मीटिंग फ़ोन पर शुरू हुई है। नेट आते ही एंट्री सर्वर पर चली जाएँगी; हिसाब और बंद करना तब होगा।"
                    en="This meeting was started on the phone. Entries go to the server when the net is back; the summary and closing happen then."
                  />
                </p>
              )}
              {online && !allDone && !problem && (
                <button
                  type="button"
                  onClick={
                    auto
                      ? () => {
                          runRef.current++;
                          stopSpeech();
                          voice.current.input.abort();
                          setPhaseBoth(previewRef.current ? "awaiting" : "idle");
                          pauseAuto();
                        }
                      : startAuto
                  }
                  aria-pressed={auto}
                  className={`btn ${auto ? "btn-reject" : "btn-accent"} mb-3 w-full max-w-md !min-h-12 text-base`}
                  data-tour="m-auto"
                >
                  <Bi
                    hi={auto ? "⏸ हैंड्स-फ़्री रोकें" : "▶ हैंड्स-फ़्री मीटिंग: ऐप हर सदस्य को बुलाएगा"}
                    en={auto ? "⏸ Pause hands-free" : "▶ Hands-free: the app calls each member"}
                  />
                </button>
              )}
              {online && <MicButton listening={phase === "listening"} working={phase === "working"} busy={phase === "readback" || phase === "saving"} onClick={onMic} disabled={phase === "saving"} />}
            </section>
          </div>

          {/* typed phrase */}
          <form onSubmit={onTypedSubmit} className="mtg-type" data-tour="m-type">
            <label htmlFor="typed">
              <Bi hi="बोलने की जगह टाइप करें" en="Or type the phrase (same as speaking), e.g. Sunita 100 savings 500 instalment" />
            </label>
            <div className="mtg-type-row">
              <input
                id="typed"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                placeholder={uiEn ? "100 savings 500 instalment" : "100 बचत 500 किस्त"}
                className="mtg-input"
              />
              <button type="submit" className="btn btn-primary on-dark !px-4">
                <Bi hi="भेजें" en="Send" />
              </button>
            </div>
            <button type="button" onClick={() => setKeypad(true)} className="mtg-keypad-link whitespace-nowrap">
              <Bi hi="नंबर कीपैड खोलें" en="Open number keypad" />
            </button>
          </form>
        </div>

        {/* all members: the register page */}
        <section className="roll" aria-label="Members" data-tour="m-roll">
          <h2>
            <Bi hi="सभी सदस्य" en="All members" />
          </h2>
          <ol>
            {members.map((m, i) => {
              const e = byId.get(m.id);
              const state = !e ? "pending" : e.absent ? "absent" : "done";
              return (
                <li key={m.id}>
                  <button type="button" onClick={() => selectMember(i)} aria-current={i === idx}>
                    <span className="no" aria-label={`क्र. ${m.rollNo}`}>
                      {m.rollNo}
                    </span>
                    <span className="min-w-0">
                      <span className="who block truncate hi">{m.nameHi}</span>
                      <span className="who block truncate en-only" lang="en">{m.nameEn}</span>
                      <span className="en hi-only" lang="en">{m.nameEn}</span>
                      <LangChip lang={m.lang} />
                    </span>
                    <span className="st" data-state={state}>
                      {state === "done" ? <Bi hi="दर्ज ✓" en="Done ✓" /> : state === "absent" ? <Bi hi="अनुपस्थित" en="Absent" /> : <Bi hi="बाकी" en="Pending" />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="mtg-engine">
            <Bi hi={<>आवाज़ इंजन: {engineName === "Browser (free)" ? "ब्राउज़र (मुफ़्त)" : engineName}</>} en={<>Voice engine: {engineName}</>} />
          </p>
        </section>
      </div>

      {keypad && (
        <Keypad
          initial={draftForCurrent?.fields ?? undefined}
          memberName={uiEn ? current.nameEn : current.nameHi}
          onCancel={() => setKeypad(false)}
          onSubmit={onKeypad}
          busy={keypadBusy}
          error={keypadError}
        />
      )}
      <Tour name="meeting" auto />
    </div>
  );
}
