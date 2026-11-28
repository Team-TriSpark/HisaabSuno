"use client";

/**
 * The meeting screen. State machine (phase):
 *   idle -> listening -> parsed (card shown) -> readback (TTS) -> awaiting (auto-listen up to 5 s,
 *   buttons always work) -> saved -> next member.
 * Side branches: choose (name or kisht-or-bachat buttons), keypad (after 2 empty or failed
 * recognitions, or on demand). The typed box calls the same handleUtterance() as the microphone,
 * and handleUtterance() calls the same server-side parser that the tests cover.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore } from "react";
import { Bi, Rupees } from "@/components/Bi";
import { nextPendingIndex, stepIndex } from "@/lib/ledger";
import { formatIndian, SPEECH_LANG } from "@/lib/readback";
import type { HistoryItem, PreviewResult } from "@/lib/service";
import type { EntryFields, GroupInfo, RosterMember } from "@/lib/types";
import { playSavedTone } from "@/lib/voice/beep";
import { VoiceError } from "@/lib/voice/types";
import { useVoice } from "@/lib/voice/useVoice";
import { EntryCard } from "./EntryCard";
import { Keypad } from "./Keypad";
import { MicButton } from "./MicButton";

type StoredEntry = EntryFields & { memberId: number };
type Phase = "idle" | "listening" | "parsed" | "readback" | "awaiting" | "choose" | "saving";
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

interface Props {
  meetingId: number;
  group: GroupInfo;
  members: RosterMember[];
  initialEntries: StoredEntry[];
}

export function MeetingScreen({ meetingId, group, members, initialEntries }: Props) {
  const router = useRouter();
  const { voice, label, fellBack } = useVoice();

  const [entries, setEntries] = useState<StoredEntry[]>(initialEntries);
  const [idx, setIdx] = useState(() => {
    const i = nextPendingIndex(members, initialEntries, -1);
    return i ?? 0;
  });
  const [phase, setPhase] = useState<Phase>("idle");
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [transcript, setTranscript] = useState("");
  const [typed, setTyped] = useState("");
  const [status, setStatus] = useState<Status>({
    hi: "माइक दबाकर एंट्री बोलिए",
    en: "Tap the mic and speak the entry",
    tone: "info",
  });
  const [keypad, setKeypad] = useState(false);
  const [voiceProblem, setVoiceProblem] = useState<VoiceProblem>(null);
  const [allDone, setAllDone] = useState(initialEntries.length >= members.length);
  // after a save: a short window to go back to that member (UI only; a new entry replaces hers)
  const [undoIdx, setUndoIdx] = useState<number | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Mirrors for async code that must see the latest values.
  const idxRef = useRef(idx);
  const entriesRef = useRef(entries);
  const previewRef = useRef<PreviewResult | null>(null);
  const historyRef = useRef<HistoryItem[]>([]);
  const failuresRef = useRef(0);
  const runRef = useRef(0);
  const usedVoiceRef = useRef(false);
  const phaseRef = useRef<Phase>("idle");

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

  const current = members[idx];
  const announce = (hi: string, en: string, tone: Status["tone"] = "info") => setStatus({ hi, en, tone });

  // Hydration-safe "this browser has no Web Speech": false on the server, real value on the client.
  const unsupportedBrowser = useSyncExternalStore(
    () => () => {},
    () => !voice.current.input.isSupported(),
    () => false,
  );
  const problem: VoiceProblem = voiceProblem ?? (unsupportedBrowser ? "unsupported" : null);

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
      const text = await voice.current.input.listen({ lang: "hi-IN", onInterim: setTranscript, maxMs });
      if (text) usedVoiceRef.current = true;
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

  async function callParse(body: Record<string, unknown>): Promise<PreviewResult> {
    const r = await fetch(`/api/meetings/${meetingId}/parse`, { method: "POST", body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error ?? "parse failed");
    return j as PreviewResult;
  }

  async function registerFailure() {
    failuresRef.current += 1;
    setPhaseBoth(previewRef.current ? "awaiting" : "idle");
    announce(MSG_UNCLEAR.hi, MSG_UNCLEAR.en, "warn");
    if (failuresRef.current >= 2) {
      setKeypad(true);
      announce("कीपैड खुल गया है, रकम भरिए", "Keypad opened: type the amounts", "warn");
    }
    await say(MSG_UNCLEAR.hi);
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
      announce(`${names}?`, "Which member? Tap a name", "warn");
      await say(`${names}?`);
      return;
    }
    if (res.needs === "amount-category" && res.parse?.ambiguousAmount) {
      const a = res.parse.ambiguousAmount;
      setChoice({ kind: "category", amount: a.amount, options: a.options as Array<"instalment" | "savings" | "interest"> });
      setPhaseBoth("choose");
      const q = `${a.options.map((o) => CATEGORY_LABEL[o].hi).join(" है या ")} है?`;
      announce(q, "Is this instalment or savings? Tap one", "warn");
      await say(`${a.amount} रुपये, ${q}`);
      return;
    }
    if (res.needs === "excess-instalment" && res.excess) {
      const x = res.excess;
      setChoice({ kind: "excess", amount: x.amount, loanLeft: x.loanLeft, toSavings: x.toSavings, capped: x.capped });
      setPhaseBoth("choose");
      const q = `₹${formatIndian(x.amount)} ज़्यादा है। बचत में डालें या किस्त ${formatIndian(x.loanLeft)} करें?`;
      announce(q, `₹${formatIndian(x.amount)} more than the loan left. Put it in savings, or make the instalment ₹${formatIndian(x.loanLeft)}?`, "warn");
      await say(q);
      return;
    }
    if (!res.readback || !res.member) return;

    setPhaseBoth("parsed");
    announce("पढ़कर सुना रहे हैं, फिर 'हाँ' बोलिए", "Reading it back. Then say haan to confirm", "info");
    setPhaseBoth("readback");
    await say(res.readback.speech, SPEECH_LANG[res.readback.lang]);
    if (run !== runRef.current) return;
    setPhaseBoth("awaiting");
    announce("सही है? 'हाँ' बोलिए, या 'नहीं, किस्त 400' जैसे सुधारिए", "Correct? Say haan, or fix it: nahi, kisht 400", "info");

    // listen for up to 5 s, but only when she is using the microphone
    if (usedVoiceRef.current && voice.current.input.isSupported()) {
      const text = await listenOnce(5000);
      if (run !== runRef.current) return;
      setPhaseBoth("awaiting");
      if (text) await handleUtterance(text, "voice");
    }
  }

  async function handleUtterance(raw: string, source: "voice" | "typed") {
    const text = raw.trim();
    const run = runRef.current;
    if (!text) return registerFailure();
    setTranscript(text);
    const cur = members[idxRef.current];
    const draft = previewRef.current;
    let res: PreviewResult;
    try {
      res = await callParse({ memberId: cur.id, text, base: draft && draft.memberId === cur.id ? draft.fields : undefined });
    } catch {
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
      return;
    }
    if (intent === "reject" && !res.fields) {
      if (draft) return askCorrection();
      announce("ठीक है, एंट्री बोलिए", "OK, speak the entry", "info");
      setPhaseBoth("idle");
      return;
    }
    if (!res.fields && !res.needs) return registerFailure(); // empty / unknown / confirm-less chatter

    void source;
    await presentDraft(res, { transcript: text, fields: res.parse?.fields, kind: source === "voice" ? "spoken" : "typed" }, run);
  }

  function runCommand(cmd: "next" | "back" | "end") {
    runRef.current++;
    voice.current.output.cancel();
    if (cmd === "end") {
      router.push(`/meeting/${meetingId}/summary`);
      return;
    }
    const n = stepIndex(members.length, idxRef.current, cmd === "next" ? 1 : -1);
    resetDraft();
    setPhaseBoth("idle");
    if (n === idxRef.current) {
      announce(cmd === "next" ? "यह आखिरी सदस्य है" : "यह पहली सदस्य है", cmd === "next" ? "This is the last member" : "This is the first member", "warn");
      return;
    }
    setIdxBoth(n);
    announce(`${members[n].nameHi}`, members[n].nameEn, "info");
  }

  async function askCorrection() {
    const run = ++runRef.current;
    voice.current.output.cancel();
    setPhaseBoth("awaiting");
    announce("ठीक है, जो गलत है वो बोलिए", "OK, say what is wrong, e.g. kisht 400", "info");
    await say("ठीक है, जो गलत है वो बोलिए");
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
    voice.current.output.cancel();
    voice.current.input.abort();
    setPhaseBoth("saving");
    try {
      const r = await fetch(`/api/meetings/${meetingId}/entries`, {
        method: "POST",
        body: JSON.stringify({ memberId: p.memberId, fields: p.fields, history: historyRef.current }),
      });
      const j = await r.json();
      if (!r.ok) {
        const overLoan = r.status === 400 && /instalment/i.test(String(j.error ?? ""));
        setPhaseBoth("awaiting");
        if (overLoan) {
          announce("किस्त बाकी लोन से ज़्यादा है, सेव नहीं हुआ। सुधारिए", "Instalment is more than the loan left. Not saved: correct it", "warn");
          await say("किस्त बाकी लोन से ज़्यादा है, सेव नहीं हुआ। सुधारिए");
        } else {
          announce("सेव नहीं हो पाया, दोबारा दबाइए", "Could not save, tap again", "warn");
        }
        return;
      }
      const saved = j.entries as StoredEntry[];
      entriesRef.current = saved;
      setEntries(saved);
      playSavedTone();
      const who = members.find((m) => m.id === p.memberId)!;
      resetDraft();
      setPhaseBoth("idle");
      announce(`${who.nameHi} की एंट्री सेव हो गई`, `${who.nameEn}: saved`, "ok");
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
    } catch {
      setPhaseBoth("awaiting");
      announce("सेव नहीं हो पाया, दोबारा दबाइए", "Could not save, tap again", "warn");
    }
  }

  // ---- handlers for the buttons ------------------------------------------------------------------------

  async function onMic() {
    if (phaseRef.current === "listening") {
      voice.current.input.stop();
      return;
    }
    const run = ++runRef.current;
    voice.current.output.cancel();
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
    voice.current.output.cancel();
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
        res = await callParse({ memberId: pick, fields: p.fields });
      } else if (choice.kind === "excess") {
        res = await callParse({ memberId: members[idxRef.current].id, fields: pick === "toSavings" ? choice.toSavings : choice.capped });
      } else {
        res = await callParse({ memberId: members[idxRef.current].id, fields: { ...p.fields, [pick as string]: choice.amount } });
      }
    } catch {
      announce("कुछ गड़बड़ हुई", "Something went wrong", "warn");
      return;
    }
    await presentDraft(res, { transcript: `[choice] ${pick}`, fields: res.fields ?? undefined, kind: "choice" }, run);
  }

  async function onKeypad(fields: Partial<EntryFields>) {
    const run = ++runRef.current;
    voice.current.output.cancel();
    try {
      const res = await callParse({ memberId: members[idxRef.current].id, fields });
      setKeypad(false);
      await presentDraft(res, { transcript: "[keypad]", fields, kind: "keypad" }, run);
    } catch {
      announce("कुछ गड़बड़ हुई", "Something went wrong", "warn");
    }
  }

  function selectMember(i: number) {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndoIdx(null);
    runRef.current++;
    voice.current.output.cancel();
    voice.current.input.abort();
    resetDraft();
    setPhaseBoth("idle");
    setIdxBoth(i);
    announce(members[i].nameHi, members[i].nameEn, "info");
  }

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
          <span className="hint">
            उदाहरण: &ldquo;सौ बचत पाँच सौ किस्त&rdquo;
            <span className="en" lang="en">
              Try: 100 bachat 500 kisht
            </span>
          </span>
        )}
      </p>
      <p role="status" aria-live="polite" className="mtg-status" data-tone={status.tone}>
        {status.hi}
        <span className="en" lang="en">
          {status.en}
        </span>
      </p>
      {undoIdx !== null && (
        <button type="button" className="mtg-undo" onClick={() => selectMember(undoIdx)}>
          सुधारें<span className="en" lang="en">Undo: re-enter {members[undoIdx]?.nameEn}</span>
        </button>
      )}
    </>
  );

  return (
    <div className="mtg">
      <header className="mtg-bar">
        <Link href="/" aria-label="होम / Home" className="mtg-back">
          ←
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h1 className="truncate !text-lg text-green-dark">
              <Bi hi="मीटिंग" en={group.name} />
            </h1>
            <span className="font-display text-lg font-bold tabular-nums text-green-dark">
              {done}/{members.length}
            </span>
          </div>
        </div>
        <Link href={`/meeting/${meetingId}/summary`} className={allDone ? "btn btn-primary on-dark !min-h-12 !px-4 text-sm" : "mtg-textlink text-sm"}>
          <Bi hi="कुल हिसाब" en="Summary" />
        </Link>
        <div className="mtg-progress" role="progressbar" aria-label="एंट्री पूरी / Entries done" aria-valuemin={0} aria-valuemax={members.length} aria-valuenow={done}>
          <span style={{ transform: `scaleX(${done / members.length})` }} />
        </div>
      </header>

      {/* banners */}
      {problem && (
        <div role="alert" className="mtg-notice">
          {problem === "unsupported" && (
            <>
              इस ब्राउज़र में बोलकर एंट्री नहीं हो सकती। Chrome या Edge में खोलिए। अभी नीचे टाइप कीजिए या कीपैड इस्तेमाल कीजिए।
              <span className="en" lang="en">Voice input is not available in this browser (use Chrome or Edge). Type the phrase or use the keypad.</span>
            </>
          )}
          {problem === "denied" && (
            <>
              माइक की अनुमति नहीं मिली। ब्राउज़र में माइक की अनुमति दीजिए। तब तक टाइप कीजिए या कीपैड इस्तेमाल कीजिए।
              <span className="en" lang="en">Microphone permission was denied. Allow it in the browser, or type / use the keypad.</span>
            </>
          )}
          {problem === "nomic" && (
            <>
              माइक नहीं मिला। टाइप कीजिए या कीपैड इस्तेमाल कीजिए।
              <span className="en" lang="en">No microphone found. Type or use the keypad.</span>
            </>
          )}
          {problem === "network" && (
            <>
              आवाज़ पहचान सेवा तक नहीं पहुँच पाए। टाइप कीजिए या कीपैड इस्तेमाल कीजिए।
              <span className="en" lang="en">Speech recognition service unreachable. Type or use the keypad.</span>
            </>
          )}
        </div>
      )}
      {fellBack && (
        <div role="status" className="mtg-notice mtg-notice--quiet">
          Sarvam उपलब्ध नहीं, ब्राउज़र की आवाज़ इस्तेमाल हो रही है
          <span className="en" lang="en">
            Sarvam unavailable, using browser voice
          </span>
        </div>
      )}

      <div className="mtg-body">
        <div className="mtg-work">
          {/* current member: her line in the book */}
          <section className="mtg-member" aria-label="Current member">
            <span className="mtg-roll" aria-label={`क्र. ${current.rollNo}`}>
              {current.rollNo}
            </span>
            <div className="min-w-0">
              <h2 className="mtg-name truncate">{current.nameHi}</h2>
              <div className="mtg-name-en">{current.nameEn}</div>
              {currentEntry && <span className="mtg-state">{currentEntry.absent ? "अनुपस्थित" : "दर्ज ✓"}</span>}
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
            {draftForCurrent?.fields && !(phase === "choose" && choice?.kind === "category") && <EntryCard preview={draftForCurrent} />}

            {/* choices */}
            {choice && phase === "choose" && (
              <section className="choose" aria-label="Choose">
                {choice.kind === "name" ? (
                  <>
                    <p className="choose-q">
                      किसकी एंट्री है?<span className="en" lang="en">Whose entry is this?</span>
                    </p>
                    <div className="choose-grid">
                      {choice.candidates.map((id) => {
                        const m = members.find((x) => x.id === id)!;
                        return (
                          <button type="button" key={id} onClick={() => onChoose(id)} className="btn btn-accent">
                            <span className="font-display text-2xl">{m.nameHi.split(" ")[0]}</span>
                            <span className="text-sm font-normal">{m.nameEn}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : choice.kind === "excess" ? (
                  <>
                    <p className="choose-q">
                      <Rupees n={choice.amount} /> ज़्यादा है। बचत में डालें या किस्त <Rupees n={choice.loanLeft} /> करें?
                      <span className="en" lang="en">
                        ₹{formatIndian(choice.amount)} is more than the loan left. Savings, or a smaller instalment?
                      </span>
                    </p>
                    <div className="choose-grid">
                      <button type="button" onClick={() => onChoose("toSavings")} className="btn btn-accent">
                        <span className="font-display text-lg">
                          <Rupees n={choice.amount} /> बचत में डालें
                        </span>
                        <span className="text-sm font-normal" lang="en">
                          Put ₹{formatIndian(choice.amount)} in savings
                        </span>
                      </button>
                      <button type="button" onClick={() => onChoose("capped")} className="btn btn-accent">
                        <span className="font-display text-lg">
                          किस्त <Rupees n={choice.loanLeft} /> करें
                        </span>
                        <span className="text-sm font-normal" lang="en">
                          Make the instalment ₹{formatIndian(choice.loanLeft)}
                        </span>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="choose-q">
                      <Rupees n={choice.amount} />: किस्त है या बचत?<span className="en" lang="en">Instalment or savings?</span>
                    </p>
                    <div className="choose-grid">
                      {choice.options.map((o) => (
                        <button type="button" key={o} onClick={() => onChoose(o)} className="btn btn-accent">
                          <span className="font-display text-2xl">{CATEGORY_LABEL[o].hi}</span>
                          <span className="text-sm font-normal">{CATEGORY_LABEL[o].en}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </section>
            )}

            {/* one live region, never remounted: CSS moves it under the mic when no draft shows */}
            <div className="mtg-heard">{voiceLines}</div>

            {canConfirm && (
              <div className="confirm">
                <button type="button" onClick={askCorrection} className="btn btn-reject">
                  <span className="mark" aria-hidden>
                    ✗
                  </span>
                  <Bi hi="नहीं, सुधारें" en="No, correct" />
                </button>
                <button type="button" onClick={saveDraft} className="btn btn-primary on-dark">
                  <span className="mark" aria-hidden>
                    ✓
                  </span>
                  <Bi hi="हाँ, सही है" en="Yes, save" />
                </button>
              </div>
            )}

            {/* mic */}
            <section className="mtg-mic">
              <MicButton listening={phase === "listening"} busy={phase === "readback" || phase === "saving"} onClick={onMic} disabled={phase === "saving"} />
            </section>
          </div>

          {/* typed phrase */}
          <form onSubmit={onTypedSubmit} className="mtg-type">
            <label htmlFor="typed">
              बोलने की जगह टाइप करें
              <span className="en" lang="en">Type the phrase (same as speaking), e.g. Sunita 100 bachat 500 kisht</span>
            </label>
            <div className="mtg-type-row">
              <input
                id="typed"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                placeholder="100 बचत 500 किस्त"
                className="mtg-input"
              />
              <button type="submit" className="btn btn-primary on-dark !px-4">
                <Bi hi="भेजें" en="Send" />
              </button>
            </div>
            <button type="button" onClick={() => setKeypad(true)} className="mtg-keypad-link whitespace-nowrap">
              नंबर कीपैड खोलें<span className="en" lang="en">Open number keypad</span>
            </button>
          </form>
        </div>

        {/* all members: the register page */}
        <section className="roll" aria-label="Members">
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
                      <span className="who block truncate">{m.nameHi}</span>
                      <span className="en" lang="en">{m.nameEn}</span>
                    </span>
                    <span className="st" data-state={state}>
                      {state === "done" ? "दर्ज ✓" : state === "absent" ? "अनुपस्थित" : "बाकी"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="mtg-engine">
            आवाज़ इंजन: {label === "sarvam" ? "Sarvam" : "Browser (free)"}
            <span className="en" lang="en">
              Voice engine
            </span>
          </p>
        </section>
      </div>

      {keypad && (
        <Keypad
          initial={draftForCurrent?.fields ?? undefined}
          memberName={current.nameHi}
          onCancel={() => setKeypad(false)}
          onSubmit={onKeypad}
        />
      )}
    </div>
  );
}
