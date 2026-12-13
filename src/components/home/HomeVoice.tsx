"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { isSpeaking, stopAllSpeech } from "@/lib/voice/speech-bus";
import { Bi } from "@/components/Bi";
import { PrivacyPrompt } from "@/components/PrivacyPrompt";
import { useSay } from "@/components/hooks";
import { startOrResume } from "@/components/HomeActions";
import { MicButton } from "@/components/meeting/MicButton";
import { answerForMember, answerQuestion, type Answer, type AnswerData } from "@/lib/answers";
import type { AskWhat } from "@/lib/commands";
import { isPrivateAnswer, maySpeak, parsePrivacyReply, readChoice, shouldAsk, writeChoice, type PrivacyChoice } from "@/lib/privacy";
import { SPEECH_LANG } from "@/lib/readback";
import { matchHomeCommand, type HomeCommand } from "@/lib/client/voice-intents";
import type { RosterMember } from "@/lib/types";
import { getUiLang, listenLang } from "@/lib/ui-lang";
import { sttHints } from "@/lib/voice/hints";
import { VoiceError } from "@/lib/voice/types";

type Line = { hi: string; en: string; tone: "info" | "ok" | "warn" };

const OPENING: Record<Exclude<HomeCommand["kind"], "unknown" | "passbook" | "start" | "ask">, Line & { href: string }> = {
  score: { hi: "स्कोर खोल रहे हैं", en: "Opening the score", tone: "ok", href: "/score" },
  register: { hi: "रजिस्टर खोल रहे हैं", en: "Opening the register", tone: "ok", href: "/meetings" },
  loans: { hi: "लोन खोल रहे हैं", en: "Opening loans", tone: "ok", href: "/loans" },
  group: { hi: "समूह खोल रहे हैं", en: "Opening the group", tone: "ok", href: "/group" },
  cluster: { hi: "सीआरपी व्यू खोल रहे हैं", en: "Opening the CRP view", tone: "ok", href: "/cluster" },
};

/**
 * "बोलकर खोलें": one mic for the whole app. "मीटिंग शुरू करो", "सुनीता की पासबुक", "स्कोर बताओ",
 * "रजिस्टर दिखाओ", "लोन". Each command is said back before the screen changes, so she knows she was heard.
 */
export function HomeVoice({ members, openMeetingId }: { members: RosterMember[]; openMeetingId?: number }) {
  const router = useRouter();
  const { say, voice } = useSay();
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [line, setLine] = useState<Line | null>(null);
  const [choices, setChoices] = useState<RosterMember[]>([]);
  const busy = useRef(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const asked = useRef<{ what: AskWhat; data: AnswerData } | null>(null);
  // a member's balance waits here until the bookkeeper says (or taps) whether it may be read aloud
  type Pending = { answer: Answer; nameHi: string; nameEn: string } | null;
  const [pending, setPendingState] = useState<Pending>(null);
  const pendingRef = useRef<Pending>(null);
  const setPending = (v: Pending) => {
    pendingRef.current = v;
    setPendingState(v);
  };
  const store = () => (typeof window === "undefined" ? null : window.sessionStorage);

  /** Show a member's balance; speak it only if this session's choice allows. Asks first when no choice yet. */
  async function deliver(a: Answer, memberId: number | null, data: AnswerData) {
    const priv = memberId !== null && isPrivateAnswer({ type: "ask_balance", memberId, what: "both" }, a);
    const choice = readChoice(store());
    if (!shouldAsk(priv, choice)) return speakAnswer(a, maySpeak(priv, choice));
    const m = data.members.find((x) => x.id === memberId);
    const nameHi = (m?.nameHi ?? "").trim().split(/\s+/)[0];
    const nameEn = (m?.nameEn ?? "").trim().split(/\s+/)[0];
    setPending({ answer: a, nameHi, nameEn });
    setAnswer(null);
    setLine(null);
    try {
      await voice.current.output.speak(`${nameHi} जी का हिसाब ज़ोर से सुनाएँ? हाँ या नहीं बोलिए।`, SPEECH_LANG.hi);
    } catch {
      /* the buttons are on screen */
    }
  }

  async function resolvePrivacy(c: PrivacyChoice) {
    const p = pendingRef.current;
    if (!p) return;
    writeChoice(store(), c);
    setPending(null);
    await speakAnswer(p.answer, c === "speak");
  }

  /** Speak an answer in its own language (a member's question is answered in hers). */
  async function speakAnswer(a: Answer, speak = true) {
    setAnswer(a);
    setLine(null);
    if (!speak) return;
    try {
      await voice.current.output.speak(a.speech, SPEECH_LANG[a.lang]);
    } catch {
      /* on screen already */
    }
  }

  async function ask(cmd: Extract<HomeCommand, { kind: "ask" }>) {
    let data: AnswerData;
    try {
      const r = await fetch("/api/group", { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      data = (await r.json()) as AnswerData;
    } catch {
      setLine({ hi: "हिसाब नहीं मिल पाया, फिर कोशिश कीजिए।", en: "Could not read the book. Try again.", tone: "warn" });
      return;
    }
    const ui = getUiLang();
    const a = answerQuestion(cmd.intent, data, ui);
    asked.current = { what: cmd.intent.type === "ask_balance" ? cmd.intent.what : "both", data };
    if (a.candidates) setChoices(data.members.filter((m) => a.candidates!.includes(m.id)));
    await deliver(a, cmd.intent.type === "ask_balance" ? cmd.intent.memberId : null, data);
  }

  async function pickCandidate(m: RosterMember) {
    const ctx = asked.current;
    if (!ctx) return router.push(`/members/${m.id}`);
    setChoices([]);
    await deliver(answerForMember(m.id, ctx.what, ctx.data), m.id, ctx.data);
  }

  async function go(cmd: HomeCommand) {
    setPending(null);
    setChoices([]);
    setAnswer(null);
    asked.current = null;
    if (cmd.kind === "ask") return ask(cmd);
    if (cmd.kind === "start") {
      setLine({ hi: "मीटिंग खोल रहे हैं", en: "Opening the meeting", tone: "ok" });
      await say("मीटिंग खोल रहे हैं", "Opening the meeting");
      try {
        const id = await startOrResume(openMeetingId);
        router.push(id > 0 ? `/meeting/${id}` : "/meeting/offline");
      } catch {
        setLine({ hi: "मीटिंग नहीं खुल पाई। ऊपर का बड़ा बटन दबाइए।", en: "Could not open the meeting. Tap the big button above.", tone: "warn" });
      }
      return;
    }
    if (cmd.kind === "passbook") {
      const m = cmd.memberId ? members.find((x) => x.id === cmd.memberId) : undefined;
      if (m) {
        setLine({ hi: `${m.nameHi} की पासबुक`, en: `${m.nameEn}: passbook`, tone: "ok" });
        await say(`${m.nameHi} की पासबुक`, `${m.nameEn}'s passbook`);
        router.push(`/members/${m.id}`);
        return;
      }
      const cands = (cmd.candidates ?? []).map((id) => members.find((x) => x.id === id)).filter(Boolean) as RosterMember[];
      setChoices(cands.length ? cands : []);
      setLine({ hi: "किसकी पासबुक? नाम दबाइए या बोलिए", en: "Whose passbook? Tap or say a name", tone: "warn" });
      await say("किसकी पासबुक?", "Whose passbook?");
      if (!cands.length) router.push("/members");
      return;
    }
    if (cmd.kind === "unknown") {
      setLine({ hi: "समझ नहीं आया। ऐसे बोलिए: “स्कोर बताओ” या “सुनीता की पासबुक”", en: "Did not catch that. Try “score” or “Sunita passbook”", tone: "warn" });
      await say("समझ नहीं आया। ऐसे बोलिए: स्कोर बताओ", "Sorry, I did not catch that. Try: score");
      return;
    }
    const o = OPENING[cmd.kind];
    setLine(o);
    await say(o.hi, o.en);
    router.push(o.href);
  }

  async function onMic() {
    if (listening) {
      voice.current.input.stop();
      return;
    }
    if (busy.current) {
      // still speaking an answer: the tap stops it (a second tap then listens)
      if (isSpeaking()) stopAllSpeech();
      return;
    }
    busy.current = true;
    voice.current.output.cancel();
    setLine(null);
    setHeard("");
    setListening(true);
    let text = "";
    try {
      text = await voice.current.input.listen({ lang: listenLang(getUiLang()), maxMs: 7000, onInterim: setHeard, hints: sttHints(members) });
    } catch (e) {
      const code = e instanceof VoiceError ? e.code : "unknown";
      setListening(false);
      busy.current = false;
      setLine(
        code === "not-allowed"
          ? { hi: "माइक की अनुमति नहीं मिली। नीचे के बटन दबाइए।", en: "Microphone permission denied. Use the buttons instead.", tone: "warn" }
          : code === "unsupported"
            ? { hi: "इस ब्राउज़र में आवाज़ नहीं चलती (Chrome में खोलिए)। बटन दबाइए।", en: "Voice does not work in this browser (use Chrome). Use the buttons.", tone: "warn" }
            : { hi: "आवाज़ सेवा तक नहीं पहुँच पाए (इंटरनेट?)। बटन दबाइए।", en: "Could not reach the voice service (internet?). Use the buttons.", tone: "warn" },
      );
      return;
    }
    setListening(false);
    setHeard(text);
    if (!text.trim()) {
      setLine({ hi: "कुछ सुनाई नहीं दिया, फिर से दबाकर बोलिए", en: "Heard nothing. Tap and speak again", tone: "warn" });
      busy.current = false;
      return;
    }
    // a spoken yes/no answers the privacy question first; anything else is a new command and drops it
    const reply = pendingRef.current ? parsePrivacyReply(text) : null;
    if (reply) await resolvePrivacy(reply);
    else await go(matchHomeCommand(text, members));
    busy.current = false;
  }

  return (
    <section className="home-voice" aria-label="Voice commands">
      <MicButton size="md" listening={listening} busy={false} onClick={onMic} idleLabel={{ hi: "बोलकर खोलें", en: "Ask by voice" }} />
      <div className="home-voice-text">
        <p className="home-voice-eg">
          <Bi hi={<>बोलिए: &ldquo;सुनीता की पासबुक&rdquo;, &ldquo;स्कोर बताओ&rdquo;, &ldquo;लोन&rdquo;, &ldquo;सुनीता की बचत कितनी है&rdquo;</>} en={<>Say: &ldquo;Sunita passbook&rdquo;, &ldquo;score&rdquo;, &ldquo;loans&rdquo;, &ldquo;how much did we collect today&rdquo;</>} />
        </p>
        <p className="home-voice-heard" aria-live="polite">
          {heard ? `“${heard}”` : " "}
        </p>
        <p role="status" aria-live="polite" className="mtg-status" data-tone={line?.tone ?? "info"}>
          {line ? <Bi hi={line.hi} en={line.en} /> : " "}
        </p>
        {answer && (
          <p className="mtg-status" data-tone="ok" aria-live="polite">
            <Bi hi={answer.textHi} en={answer.textEn} />
          </p>
        )}
        {pending && <PrivacyPrompt nameHi={pending.nameHi} nameEn={pending.nameEn} onChoose={(speak) => void resolvePrivacy(speak ? "speak" : "screen")} />}
        {choices.length > 0 && (
          <div className="choose-grid">
            {choices.map((m) => (
              <button key={m.id} type="button" className="btn btn-accent" onClick={() => (asked.current ? pickCandidate(m) : router.push(`/members/${m.id}`))}>
                <Bi hi={m.nameHi} en={m.nameEn} />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
