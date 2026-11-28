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
import { SPEECH_LANG } from "@/lib/readback";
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
  | { kind: "category"; amount: number; options: Array<"instalment" | "savings" | "interest"> };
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
      if (!r.ok) throw new Error(j.error ?? "save failed");
      const saved = j.entries as StoredEntry[];
      entriesRef.current = saved;
      setEntries(saved);
      playSavedTone();
      const who = members.find((m) => m.id === p.memberId)!;
      resetDraft();
      setPhaseBoth("idle");
      announce(`${who.nameHi} की एंट्री सेव हो गई`, `${who.nameEn}: saved`, "ok");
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
      } else {
        res = await callParse({ memberId: members[idxRef.current].id, fields: { ...p.fields, [pick as string]: choice.amount } });
      }
    } catch {
      announce("कुछ गड़बड़ हुई", "Something went wrong", "warn");
      return;
    }
    historyRef.current = historyRef.current;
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

  return (
    <div className="mx-auto min-h-dvh w-full max-w-[480px] px-4 pb-28 pt-3">
      <header className="mb-3 flex items-center gap-3">
        <Link href="/" aria-label="होम / Home" className="btn btn-ghost !min-h-12 !w-12 !rounded-full !p-0 text-xl">
          ←
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h1 className="truncate text-lg font-bold text-green-dark">
              <Bi hi="मीटिंग" en={group.name} />
            </h1>
            <span className="text-sm font-semibold tabular-nums text-green-dark">
              {done}/{members.length}
            </span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-cream-2" role="progressbar" aria-valuemin={0} aria-valuemax={members.length} aria-valuenow={done}>
            <div className="h-full rounded-full bg-green-deep transition-all" style={{ width: `${(done / members.length) * 100}%` }} />
          </div>
        </div>
        <Link href={`/meeting/${meetingId}/summary`} className={`btn !min-h-12 !px-3 text-sm ${allDone ? "btn-primary on-dark" : "btn-ghost"}`}>
          <Bi hi="कुल हिसाब" en="Summary" />
        </Link>
      </header>

      {/* banners */}
      {problem && (
        <div role="alert" className="mb-3 rounded-xl border border-warn bg-warn-soft p-3 text-sm">
          {problem === "unsupported" && (
            <>
              इस ब्राउज़र में बोलकर एंट्री नहीं हो सकती। Chrome या Edge में खोलिए। अभी नीचे टाइप कीजिए या कीपैड इस्तेमाल कीजिए।
              <span className="en !text-ink/70">Voice input is not available in this browser (use Chrome or Edge). Type the phrase or use the keypad.</span>
            </>
          )}
          {problem === "denied" && (
            <>
              माइक की अनुमति नहीं मिली। ब्राउज़र में माइक की अनुमति दीजिए। तब तक टाइप कीजिए या कीपैड इस्तेमाल कीजिए।
              <span className="en !text-ink/70">Microphone permission was denied. Allow it in the browser, or type / use the keypad.</span>
            </>
          )}
          {problem === "nomic" && (
            <>
              माइक नहीं मिला। टाइप कीजिए या कीपैड इस्तेमाल कीजिए।
              <span className="en !text-ink/70">No microphone found. Type or use the keypad.</span>
            </>
          )}
          {problem === "network" && (
            <>
              आवाज़ पहचान सेवा तक नहीं पहुँच पाए। टाइप कीजिए या कीपैड इस्तेमाल कीजिए।
              <span className="en !text-ink/70">Speech recognition service unreachable. Type or use the keypad.</span>
            </>
          )}
        </div>
      )}
      {fellBack && (
        <div role="status" className="mb-3 rounded-xl border border-line bg-turmeric-soft p-2 text-center text-sm">
          Sarvam unavailable, using browser voice
          <span className="en !text-ink/70">Sarvam उपलब्ध नहीं, ब्राउज़र की आवाज़ इस्तेमाल हो रही है</span>
        </div>
      )}

      {/* current member */}
      <section className="card mb-3 overflow-hidden" aria-label="Current member">
        <div className="flex items-center gap-3 bg-green-deep px-4 py-3 text-white">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-turmeric text-lg font-bold text-ink">{current.rollNo}</span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-2xl font-bold leading-tight">{current.nameHi}</div>
            <div className="text-sm text-white/80">{current.nameEn}</div>
          </div>
          {byId.get(current.id) && (
            <span className="rounded-full bg-white/15 px-2 py-1 text-xs font-bold">{byId.get(current.id)!.absent ? "अनुपस्थित" : "दर्ज ✓"}</span>
          )}
        </div>
        <dl className="grid grid-cols-3 divide-x divide-line text-center">
          <div className="px-1 py-3">
            <dt>
              <Bi hi="बचत" en="Savings" />
            </dt>
            <dd className="mt-1 font-bold text-green-deep">
              <Rupees n={current.savings} />
            </dd>
          </div>
          <div className="px-1 py-3">
            <dt>
              <Bi hi="बाकी लोन" en="Loan left" />
            </dt>
            <dd className="mt-1 font-bold text-warn">
              <Rupees n={current.loanLeft} />
            </dd>
          </div>
          <div className="px-1 py-3">
            <dt>
              <Bi hi="आम किस्त" en="Usual instalment" />
            </dt>
            <dd className="mt-1 font-bold">
              <Rupees n={current.usualInstalment} />
            </dd>
          </div>
        </dl>
      </section>

      {/* entry card */}
      {draftForCurrent?.fields && <EntryCard preview={draftForCurrent} />}

      {/* choices */}
      {choice && phase === "choose" && (
        <section className="card mb-3 border-2 border-turmeric p-3" aria-label="Choose">
          {choice.kind === "name" ? (
            <>
              <p className="mb-2 font-bold">
                किसकी एंट्री है?<span className="en">Whose entry is this?</span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                {choice.candidates.map((id) => {
                  const m = members.find((x) => x.id === id)!;
                  return (
                    <button key={id} onClick={() => onChoose(id)} className="btn btn-accent !min-h-20 flex-col">
                      <span className="text-xl">{m.nameHi.split(" ")[0]}</span>
                      <span className="text-xs font-normal">{m.nameEn}</span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <p className="mb-2 font-bold">
                <Rupees n={choice.amount} /> — किस्त है या बचत?<span className="en">Instalment or savings?</span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                {choice.options.map((o) => (
                  <button key={o} onClick={() => onChoose(o)} className="btn btn-accent !min-h-20 flex-col">
                    <span className="text-xl">{CATEGORY_LABEL[o].hi}</span>
                    <span className="text-xs font-normal">{CATEGORY_LABEL[o].en}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {/* mic */}
      <section className="mb-3 flex flex-col items-center">
        <MicButton listening={phase === "listening"} busy={phase === "readback" || phase === "saving"} onClick={onMic} disabled={phase === "saving"} />
        <p className="mt-3 min-h-6 max-w-full break-words px-2 text-center text-lg font-semibold text-ink" aria-label="Transcript">
          {transcript ? `“${transcript}”` : <span className="text-sm font-normal text-muted">उदाहरण: &ldquo;सौ बचत पाँच सौ किस्त&rdquo;</span>}
        </p>
        <p role="status" aria-live="polite" className={`mt-1 rounded-xl px-3 py-2 text-center text-sm font-semibold ${status.tone === "ok" ? "bg-green-soft text-green-dark" : status.tone === "warn" ? "bg-warn-soft text-warn" : "bg-cream-2 text-ink"}`}>
          {status.hi}
          <span className="en !text-current opacity-80">{status.en}</span>
        </p>
      </section>

      {/* confirm / reject */}
      {canConfirm && (
        <div className="mb-4 grid grid-cols-2 gap-3">
          <button onClick={askCorrection} aria-label="नहीं, सुधारें / No, correct it" className="btn !min-h-16 border-2 border-warn bg-warn-soft text-warn">
            <span className="text-3xl" aria-hidden>
              ✗
            </span>
            <Bi hi="नहीं, सुधारें" en="No, correct" />
          </button>
          <button onClick={saveDraft} aria-label="हाँ, सही है / Yes, correct" className="btn btn-primary on-dark !min-h-16">
            <span className="text-3xl" aria-hidden>
              ✓
            </span>
            <Bi hi="हाँ, सही है" en="Yes, save" />
          </button>
        </div>
      )}

      {/* typed phrase */}
      <form onSubmit={onTypedSubmit} className="card mb-3 p-3">
        <label htmlFor="typed" className="mb-1 block text-sm font-semibold">
          बोलने की जगह टाइप करें
          <span className="en">Type the phrase (same as speaking), e.g. Sunita 100 bachat 500 kisht</span>
        </label>
        <div className="flex gap-2">
          <input
            id="typed"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            placeholder="100 बचत 500 किस्त"
            className="min-h-14 min-w-0 flex-1 rounded-xl border-2 border-line bg-white px-3 text-lg"
          />
          <button type="submit" className="btn btn-primary on-dark !min-h-14 !px-4">
            <Bi hi="भेजें" en="Send" />
          </button>
        </div>
        <button type="button" onClick={() => setKeypad(true)} className="mt-2 w-full rounded-xl py-2 text-sm font-semibold text-green-deep underline">
          नंबर कीपैड खोलें<span className="en">Open number keypad</span>
        </button>
      </form>

      {keypad && (
        <Keypad
          initial={draftForCurrent?.fields ?? undefined}
          memberName={current.nameHi}
          onCancel={() => setKeypad(false)}
          onSubmit={onKeypad}
        />
      )}

      {/* all members */}
      <section aria-label="Members">
        <h2 className="mb-2 text-base font-bold text-green-dark">
          <Bi hi="सभी सदस्य" en="All members" />
        </h2>
        <ul className="card divide-y divide-line">
          {members.map((m, i) => {
            const e = byId.get(m.id);
            const state = !e ? "pending" : e.absent ? "absent" : "done";
            return (
              <li key={m.id}>
                <button onClick={() => selectMember(i)} aria-current={i === idx} className={`flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left ${i === idx ? "bg-turmeric-soft" : ""}`}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green-soft text-sm font-bold text-green-dark">{m.rollNo}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{m.nameHi}</span>
                    <span className="en">{m.nameEn}</span>
                  </span>
                  <span
                    className={`rounded-full px-2 py-1 text-xs font-bold ${state === "done" ? "bg-green-deep text-white" : state === "absent" ? "bg-cream-2 text-muted" : "border border-line text-muted"}`}
                  >
                    {state === "done" ? "दर्ज ✓" : state === "absent" ? "अनुपस्थित" : "बाकी"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <p className="mt-4 text-center text-xs text-muted">
        {label === "sarvam" ? "Voice engine: Sarvam" : "Voice engine: Browser (free)"}
      </p>
    </div>
  );
}
