"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bi, Rupees } from "@/components/Bi";
import { useSay } from "@/components/hooks";
import { CheckIcon, CrossIcon, GroupIcon, LockIcon, PlusIcon } from "@/components/Icons";
import { MicButton } from "@/components/meeting/MicButton";
import { api, type NewMember } from "@/lib/client/api";
import { matchNewMember, type NewMemberIntent } from "@/lib/client/voice-intents";
import { LANG_OPTIONS } from "@/lib/lang-names";
import { localScriptLang } from "@/lib/parse/normalize";
import { formatIndian } from "@/lib/readback";
import { parseRoster, type RosterResult } from "@/lib/roster-import";
import type { Lang } from "@/lib/types";
import { getUiLang, listenLang } from "@/lib/ui-lang";

type Tab = "members" | "create" | "join";
type Line = { hi: string; en: string; tone: "info" | "ok" | "warn" };
interface Member {
  id: number;
  rollNo: number;
  nameHi: string;
  nameEn: string;
  savings: number;
  loanLeft: number;
}

const failLine = (r: { missing: boolean; offline: boolean; error: string }): Line =>
  r.missing
    ? { hi: "यह हिस्सा जल्द आ रहा है। डेमो समूह पूरा चलता है।", en: "This part is coming soon. The demo group works fully.", tone: "warn" }
    : r.offline
      ? { hi: "इंटरनेट नहीं है। इंटरनेट आने पर फिर कोशिश कीजिए।", en: "No internet. Try again once you are online.", tone: "warn" }
      : { hi: `नहीं हो पाया: ${r.error}`, en: `Did not work: ${r.error}`, tone: "warn" };

/** "नया सदस्य पूजा शर्मा, बचत दो हज़ार" -> read back -> confirm. Returns the confirmed member to the caller. */
function VoiceAddMember({ onConfirm, busy }: { onConfirm: (m: NewMemberIntent) => void | boolean | Promise<void | boolean>; busy?: boolean }) {
  const { say, voice } = useSay();
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [draft, setDraft] = useState<NewMemberIntent | null>(null);
  const [line, setLine] = useState<Line | null>(null);

  async function onMic() {
    if (listening) {
      voice.current.input.stop();
      return;
    }
    voice.current.output.cancel();
    setDraft(null);
    setHeard("");
    setListening(true);
    let text = "";
    try {
      text = await voice.current.input.listen({ lang: listenLang(getUiLang()), maxMs: 9000, onInterim: setHeard });
    } catch {
      setLine({ hi: "माइक नहीं चला। नीचे नाम टाइप कीजिए।", en: "Microphone failed. Type the name below.", tone: "warn" });
      return;
    } finally {
      setListening(false);
    }
    setHeard(text);
    const m = matchNewMember(text);
    if (!m) {
      setLine({ hi: "नाम समझ नहीं आया। ऐसे बोलिए: “नया सदस्य पूजा शर्मा, बचत दो हज़ार”", en: "Did not catch a name. Say: “new member Pooja Sharma, savings 2000”", tone: "warn" });
      await say("नाम समझ नहीं आया, फिर से बोलिए", "I did not catch a name, please say it again");
      return;
    }
    setDraft(m);
    const hi = `नया सदस्य ${m.nameHi}${m.savings ? `, बचत ${m.savings} रुपये` : ""}${m.loanLeft ? `, लोन ${m.loanLeft} रुपये` : ""}। सही है?`;
    const en = `New member ${m.nameHi}${m.savings ? `, savings ${m.savings} rupees` : ""}${m.loanLeft ? `, loan ${m.loanLeft} rupees` : ""}. Is that right?`;
    setLine({ hi: "पढ़कर सुना रहे हैं, सही हो तो हाँ दबाइए", en: "Reading it back; tap yes if it is right", tone: "info" });
    await say(hi, en);
  }

  return (
    <div className="addm">
      <MicButton size="md" listening={listening} busy={false} onClick={onMic} idleLabel={{ hi: "बोलकर सदस्य जोड़ें", en: "Add a member by voice" }} />
      <p className="home-voice-eg text-center">
        <Bi hi={<>बोलिए: &ldquo;नया सदस्य पूजा शर्मा, बचत दो हज़ार&rdquo;</>} en={<>Say: &ldquo;new member Pooja Sharma, savings 2000&rdquo;</>} />
      </p>
      <p className="home-voice-heard text-center" aria-live="polite">
        {heard ? `“${heard}”` : " "}
      </p>
      {draft && (
        <div className="slip addm-slip">
          <ul className="slip-lines">
            <li className="slip-line">
              <Bi hi="नाम" en="Name" className="font-semibold" />
              <span className="amt !text-xl">{draft.nameHi}</span>
            </li>
            <li className="slip-line">
              <Bi hi="बचत" en="Savings" className="font-semibold" />
              <Rupees n={draft.savings} className="amt" />
            </li>
            {draft.loanLeft > 0 && (
              <li className="slip-line">
                <Bi hi="बाकी लोन" en="Loan left" className="font-semibold" />
                <Rupees n={draft.loanLeft} className="amt" />
              </li>
            )}
          </ul>
          <div className="vote-pair mt-4">
            <button type="button" className="btn btn-reject" onClick={() => setDraft(null)}>
              <CrossIcon /> <Bi hi="नहीं" en="No" />
            </button>
            <button
              type="button"
              className="btn btn-primary on-dark"
              disabled={busy}
              onClick={async () => {
                const ok = await onConfirm(draft);
                if (ok === false) return; // keep the draft (and the failure line) so she can try again
                setDraft(null);
                setHeard("");
                setLine(null);
              }}
            >
              <CheckIcon /> <Bi hi="हाँ, जोड़ें" en="Yes, add" />
            </button>
          </div>
        </div>
      )}
      <p role="status" aria-live="polite" className="mtg-status text-center" data-tone={line?.tone ?? "info"}>
        {line ? <Bi hi={line.hi} en={line.en} /> : " "}
      </p>
    </div>
  );
}

/**
 * The language a member is read back in. Lists only languages that are really registered (the core five and the
 * language packs). Until she picks one, it follows the script of the typed name: a Telugu name selects Telugu.
 */
function LangPicker({ id, value, onChange }: { id: string; value: Lang; onChange: (l: Lang) => void }) {
  return (
    <div className="field mt-3">
      <label htmlFor={id}>
        <Bi hi="पढ़कर सुनाने की भाषा" en="Read-back language" />
      </label>
      <select id={id} className="mtg-input" value={value} onChange={(e) => onChange(e.target.value as Lang)}>
        {LANG_OPTIONS.map((o) => (
          <option key={o.code} value={o.code} lang={o.code}>
            {o.native === o.en ? o.en : `${o.native} (${o.en})`}
          </option>
        ))}
      </select>
    </div>
  );
}

/** The picked language, else the one the name's script points to, else Hindi. */
const langFor = (picked: Lang | null, name: string): Lang => picked ?? localScriptLang(name) ?? "hi";

function MembersTab({ members, demo }: { members: Member[]; demo: boolean }) {
  const router = useRouter();
  const { say } = useSay();
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<Line | null>(null);
  const [name, setName] = useState("");
  const [savings, setSavings] = useState("");
  const [lang, setLang] = useState<Lang | null>(null);

  async function add(m: NewMember) {
    setBusy(true);
    const r = await api.addMember(m);
    setBusy(false);
    if (!r.ok) {
      const l = failLine(r);
      setLine(l);
      await say(l.hi, l.en);
      return false;
    }
    const l: Line = { hi: `${m.nameHi} जुड़ गईं`, en: `${m.nameHi} added`, tone: "ok" };
    setLine(l);
    void say(l.hi, l.en);
    router.refresh();
    return true;
  }

  return (
    <div className="page-cols">
      <div className="page-main">
        <section className="well" aria-label="Who can see this">
          <LockIcon size={20} />
          <span className="text-sm">
            {demo ? (
              <Bi hi="यह डेमो समूह सिर्फ़ इस फ़ोन/ब्राउज़र में है। कोई और इसे नहीं देख सकता।" en="This demo group lives only in this browser. Nobody else can see it." />
            ) : (
              <Bi hi="यह समूह समूह-कोड और PIN से ही दूसरे फ़ोन पर खुलता है।" en="This group opens on another phone only with its group code and PIN." />
            )}
          </span>
        </section>
        {!demo && (
          <button
            type="button"
            className="btn btn-ghost"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await api.leaveGroup();
              setBusy(false);
              router.push("/");
              router.refresh();
            }}
          >
            <Bi hi="इस फ़ोन से समूह बंद करें (डेमो पर लौटें)" en="Close this group on this phone (back to the demo)" />
          </button>
        )}
        <VoiceAddMember onConfirm={(m) => add({ nameHi: m.nameHi, savings: m.savings, loanLeft: m.loanLeft, ...(m.lang ? { lang: m.lang } : {}) })} busy={busy} />
        <form
          className="mtg-type"
          onSubmit={async (e) => {
            e.preventDefault();
            const n = name.trim();
            if (!n) return;
            const ok = await add({ nameHi: n, savings: Number(savings) || 0, lang: langFor(lang, n) });
            if (ok) {
              setName("");
              setSavings("");
              setLang(null);
            }
          }}
        >
          <label htmlFor="m-name">
            <Bi hi="या टाइप करके जोड़ें" en="Or type to add" />
          </label>
          <div className="form-grid">
            <input id="m-name" className="mtg-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="पूजा शर्मा" autoComplete="off" aria-label="Name / नाम" />
            <input className="mtg-input" value={savings} onChange={(e) => setSavings(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="₹ 0" aria-label="Savings / बचत" />
            <button type="submit" className="btn btn-primary on-dark" disabled={busy}>
              <PlusIcon /> <Bi hi="जोड़ें" en="Add" />
            </button>
          </div>
          <LangPicker id="m-lang" value={langFor(lang, name)} onChange={setLang} />
        </form>
        <p role="status" aria-live="polite" className="mtg-status" data-tone={line?.tone ?? "info"}>
          {line ? <Bi hi={line.hi} en={line.en} /> : " "}
        </p>
      </div>
      <section className="roll page-side" aria-label="Members">
        <h2>
          <Bi hi={`सदस्य (${members.length})`} en={`Members (${members.length})`} />
        </h2>
        <ol>
          {members.map((m) => (
            <li key={m.id}>
              <Link href={`/members/${m.id}`} className="roll-row">
                <span className="no">{m.rollNo}</span>
                <span className="who block truncate min-w-0">
                  <Bi hi={m.nameHi} en={m.nameEn} />
                </span>
                <Rupees n={m.savings} className="st" />
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

/** A member in the new-group list: a voice or typed one, or one imported from a roster (which may carry an English name and instalment). */
type ListMember = NewMemberIntent & { nameEn?: string; usualInstalment?: number };

/** Paste or upload an existing member list (LokOS, e-Shakti, Excel, a register); preview it, then fill the form's members. */
function ImportRoster({ onUse }: { onUse: (m: ListMember[]) => void }) {
  const [text, setText] = useState("");
  const [res, setRes] = useState<RosterResult | null>(null);
  const [used, setUsed] = useState(false);

  function read(t: string) {
    setText(t);
    setUsed(false);
    setRes(t.trim() ? parseRoster(t) : null);
  }

  return (
    <details className="mt-3">
      <summary className="cursor-pointer font-semibold">
        <Bi hi="सदस्य सूची डालें (LokOS / Excel से पेस्ट करें)" en="Import member list (paste from LokOS / Excel)" />
      </summary>
      <div className="mt-2 grid gap-2">
        <textarea
          className="mtg-input !h-auto min-h-28 w-full"
          rows={5}
          value={text}
          onChange={(e) => read(e.target.value)}
          placeholder={"नाम\tबचत\tबाकी लोन\nसुनीता देवी\t2300\t3500"}
          aria-label="Member list: paste here / सदस्य सूची यहाँ पेस्ट करें"
          spellCheck={false}
        />
        <label className="btn btn-ghost cursor-pointer justify-center">
          <Bi hi="फ़ाइल चुनें (.csv, .txt)" en="Choose a file (.csv, .txt)" />
          <input
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            className="visually-hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f && f.size <= 500_000) read(await f.text());
            }}
          />
        </label>
        {res && (
          <div aria-live="polite" className="grid gap-2">
            {res.members.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left">
                      <th>#</th>
                      <th><Bi hi="नाम" en="Name" /></th>
                      <th className="text-right"><Bi hi="बचत" en="Savings" /></th>
                      <th className="text-right"><Bi hi="लोन" en="Loan" /></th>
                      <th><Bi hi="भाषा" en="Lang" /></th>
                    </tr>
                  </thead>
                  <tbody>
                    {res.members.map((m, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        <td className="truncate">{m.nameHi}</td>
                        <td className="text-right tabular-nums">{m.savings === undefined ? "—" : `₹${formatIndian(m.savings)}`}</td>
                        <td className="text-right tabular-nums">{m.loanLeft === undefined ? "—" : `₹${formatIndian(m.loanLeft)}`}</td>
                        <td>{m.lang ?? "hi"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {res.problems.length > 0 && (
              <ul className="text-sm" role="list">
                {res.problems.map((p, i) => (
                  <li key={i}>
                    <b>{`पंक्ति / Row ${p.row}: `}</b>
                    {p.message}
                  </li>
                ))}
              </ul>
            )}
            {res.members.length === 0 ? (
              <p className="text-sm"><Bi hi="कोई सदस्य नहीं मिला।" en="No members found." /></p>
            ) : (
              <button
                type="button"
                className="btn"
                disabled={used}
                onClick={() => {
                  onUse(res.members.map((m) => ({ ...m, savings: m.savings ?? 0, loanLeft: m.loanLeft ?? 0, lang: m.lang as Lang | undefined })));
                  setUsed(true);
                }}
              >
                <CheckIcon /> <Bi hi={`ये ${res.members.length} सदस्य लें`} en={`Use these members (${res.members.length})`} />
              </button>
            )}
          </div>
        )}
      </div>
    </details>
  );
}

function CreateTab() {
  const router = useRouter();
  const { say } = useSay();
  const [name, setName] = useState("");
  const [weekly, setWeekly] = useState("100");
  const [pin, setPin] = useState("");
  // optional maker-checker: the president or treasurer approves each meeting close with her own PIN
  const [checkerPin, setCheckerPin] = useState("");
  const [checkerRole, setCheckerRole] = useState<"president" | "treasurer">("president");
  const [list, setList] = useState<ListMember[]>([]);
  const [typed, setTyped] = useState("");
  const [lang, setLang] = useState<Lang | null>(null);
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<Line | null>(null);
  const [made, setMade] = useState<{ code: string } | null>(null);

  const pinOk = /^\d{4}$/.test(pin);
  const checkerOk = checkerPin === "" || (/^\d{4}$/.test(checkerPin) && checkerPin !== pin);
  const canCreate = name.trim().length > 1 && pinOk && checkerOk && list.length > 0 && Number(weekly) > 0;

  async function create() {
    if (!canCreate) {
      setLine({ hi: "नाम, 4 अंकों का PIN और कम से कम एक सदस्य चाहिए।", en: "Need a name, a 4-digit PIN and at least one member.", tone: "warn" });
      return;
    }
    setBusy(true);
    const r = await api.createGroup({
      name: name.trim(),
      weeklySaving: Number(weekly),
      pin,
      ...(checkerPin ? { checkerPin, checkerRole } : {}),
      members: list.map((m) => ({ nameHi: m.nameHi, nameEn: m.nameEn ?? m.nameHi, lang: m.lang ?? "hi", savings: m.savings, loanLeft: m.loanLeft, ...(m.usualInstalment ? { usualInstalment: m.usualInstalment } : {}) })),
    });
    setBusy(false);
    if (!r.ok) {
      const l = failLine(r);
      setLine(l);
      await say(l.hi, l.en);
      return;
    }
    setMade({ code: r.data.code });
    await say(`समूह बन गया। कोड है ${r.data.code.split("").join(" ")}`, `Group created. The code is ${r.data.code.split("").join(" ")}`);
  }

  if (made) {
    return (
      <section className="made" aria-live="polite">
        <span className="intro-icon">
          <CheckIcon size={40} />
        </span>
        <h2>
          <Bi hi="समूह बन गया" en="Group created" />
        </h2>
        <p className="book-note">
          <Bi hi="यह कोड और अपना PIN कॉपी में लिख लीजिए। दूसरे फ़ोन पर यही दोनों चाहिए।" en="Write this code and your PIN in the book. Another phone needs both." />
        </p>
        <p className="code-big" aria-label={`Group code ${made.code.split("").join(" ")}`}>
          {made.code}
        </p>
        <button
          type="button"
          className="btn btn-primary on-dark w-full !min-h-16 text-lg"
          onClick={() => {
            router.push("/");
            router.refresh();
          }}
        >
          <Bi hi="नए समूह पर जाएँ" en="Open the new group" />
        </button>
      </section>
    );
  }

  return (
    <div className="page-cols">
      <div className="page-main">
        <div className="field">
          <label htmlFor="g-name">
            <Bi hi="समूह का नाम" en="Group name" />
          </label>
          <input id="g-name" className="mtg-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="जय माँ लक्ष्मी SHG" autoComplete="off" />
        </div>
        <div className="form-grid form-grid--two">
          <div className="field">
            <label htmlFor="g-weekly">
              <Bi hi="हर हफ्ते की बचत (₹)" en="Weekly saving (₹)" />
            </label>
            <input id="g-weekly" className="mtg-input" value={weekly} onChange={(e) => setWeekly(e.target.value.replace(/\D/g, ""))} inputMode="numeric" />
          </div>
          <div className="field">
            <label htmlFor="g-pin">
              <Bi hi="4 अंकों का PIN" en="4-digit PIN" />
            </label>
            <input
              id="g-pin"
              className="mtg-input"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              inputMode="numeric"
              type="password"
              autoComplete="new-password"
              aria-invalid={pin.length > 0 && !pinOk}
            />
          </div>
        </div>
        <div className="form-grid form-grid--two">
          <div className="field">
            <label htmlFor="g-checker-role">
              <Bi hi="मंज़ूरी देने वाली (वैकल्पिक)" en="Approver (optional)" />
            </label>
            <select id="g-checker-role" className="mtg-input" value={checkerRole} onChange={(e) => setCheckerRole(e.target.value as "president" | "treasurer")}>
              <option value="president">प्रधान / President</option>
              <option value="treasurer">कोषाध्यक्ष / Treasurer</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="g-checker-pin">
              <Bi hi="उनका 4 अंकों का PIN" en="Approver's 4-digit PIN" />
            </label>
            <input
              id="g-checker-pin"
              className="mtg-input"
              value={checkerPin}
              onChange={(e) => setCheckerPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              inputMode="numeric"
              type="password"
              autoComplete="new-password"
              aria-invalid={checkerPin.length > 0 && !checkerOk}
            />
          </div>
        </div>
        <p className="book-note">
          <Bi hi="भरने पर मीटिंग बंद करने के लिए प्रधान या कोषाध्यक्ष का PIN भी चाहिए (हिसाब रखने वाली दीदी के PIN से अलग)।" en="If set, closing a meeting also needs the president's or treasurer's PIN (different from the bookkeeper's)." />
        </p>
        <p className="book-note">
          <Bi hi="PIN सिर्फ़ हिसाब रखने वाली दीदी के पास रहे। साझा फ़ोन पर भी समूह सुरक्षित रहेगा।" en="Only the bookkeeper keeps the PIN, so the group stays safe on a shared phone." />
        </p>
        <button type="button" className="btn btn-primary on-dark w-full !min-h-16 text-lg" disabled={busy} onClick={create}>
          <GroupIcon size={26} /> <Bi hi={`समूह बनाएँ (${list.length} सदस्य)`} en={`Create group (${list.length} members)`} />
        </button>
        <p role="status" aria-live="polite" className="mtg-status" data-tone={line?.tone ?? "info"}>
          {line ? <Bi hi={line.hi} en={line.en} /> : " "}
        </p>
      </div>
      <section className="page-side" aria-label="Members">
        <h2 className="!text-lg">
          <Bi hi="सदस्य" en="Members" />
        </h2>
        <VoiceAddMember onConfirm={(m) => setList((l) => [...l, m])} />
        <ImportRoster onUse={(ms) => setList(ms)} />
        <form
          className="mtg-type-row"
          onSubmit={(e) => {
            e.preventDefault();
            const m = matchNewMember(typed) ?? (typed.trim() ? { nameHi: typed.trim(), savings: 0, loanLeft: 0 } : null);
            // the picked language wins; otherwise the script of the typed name decides (a Telugu name -> Telugu)
            if (m) setList((l) => [...l, { ...m, lang: langFor(lang, m.nameHi) }]);
            setTyped("");
            setLang(null);
          }}
        >
          <input className="mtg-input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="पूजा शर्मा 500" aria-label="Member name and savings / नाम और बचत" autoComplete="off" />
          <button type="submit" className="btn btn-ghost !px-4">
            <PlusIcon /> <span className="visually-hidden">Add</span>
          </button>
        </form>
        <LangPicker id="g-lang" value={langFor(lang, typed)} onChange={setLang} />
        {list.length > 0 && (
          <ol className="new-list">
            {list.map((m, i) => (
              <li key={i}>
                <span className="no">{i + 1}</span>
                <span className="min-w-0 truncate font-semibold">{m.nameHi}</span>
                <span className="tabular-nums text-sm">₹{formatIndian(m.savings)}</span>
                <button type="button" className="net-btn" aria-label={`हटाएँ / Remove ${m.nameHi}`} onClick={() => setList((l) => l.filter((_, j) => j !== i))}>
                  <CrossIcon size={16} />
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function JoinTab() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<Line | null>(null);
  return (
    <form
      className="join"
      onSubmit={async (e) => {
        e.preventDefault();
        if (code.length !== 6 || pin.length !== 4) {
          setLine({ hi: "6 अक्षर का कोड और 4 अंकों का PIN भरिए।", en: "Enter the 6-character code and the 4-digit PIN.", tone: "warn" });
          return;
        }
        setBusy(true);
        const r = await api.joinGroup(code, pin);
        setBusy(false);
        if (!r.ok) {
          setLine(
            r.status === 401 || r.status === 403 || r.status === 404
              ? { hi: "कोड या PIN गलत है। दोबारा देखिए।", en: "Code or PIN is wrong. Check and try again.", tone: "warn" }
              : r.status === 429
                ? { hi: "बहुत बार गलत PIN। थोड़ी देर बाद कोशिश कीजिए।", en: "Too many wrong tries. Wait a little and try again.", tone: "warn" }
                : failLine(r),
          );
          return;
        }
        router.push("/");
        router.refresh();
      }}
    >
      <p className="book-note">
        <Bi hi="दूसरे फ़ोन पर बना समूह यहाँ खोलें। कोड और PIN हिसाब रखने वाली दीदी से लीजिए।" en="Open a group made on another phone. Get the code and PIN from the bookkeeper." />
      </p>
      <div className="field">
        <label htmlFor="j-code">
          <Bi hi="समूह कोड (6 अक्षर)" en="Group code (6 characters)" />
        </label>
        <input
          id="j-code"
          className="mtg-input code-input"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
        />
      </div>
      <div className="field">
        <label htmlFor="j-pin">
          <Bi hi="PIN (4 अंक)" en="PIN (4 digits)" />
        </label>
        <input id="j-pin" className="mtg-input" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" type="password" autoComplete="current-password" />
      </div>
      <button type="submit" className="btn btn-primary on-dark w-full !min-h-16 text-lg" disabled={busy}>
        <LockIcon /> <Bi hi="समूह खोलें" en="Open group" />
      </button>
      <p role="status" aria-live="polite" className="mtg-status" data-tone={line?.tone ?? "info"}>
        {line ? <Bi hi={line.hi} en={line.en} /> : " "}
      </p>
    </form>
  );
}

/** Group: its members (add by voice or form), make a real group (code + PIN), or open one from another phone. */
export function GroupScreen({ members, demo }: { members: Member[]; demo: boolean }) {
  const [tab, setTab] = useState<Tab>("members");
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void api.group().then((r) => {
      if (alive && r.ok && r.data.group.code) setCode(r.data.group.code);
    });
    return () => {
      alive = false;
    };
  }, []);
  const tabs: Array<{ id: Tab; hi: string; en: string }> = [
    { id: "members", hi: "सदस्य", en: "Members" },
    { id: "create", hi: "नया समूह", en: "New group" },
    { id: "join", hi: "दूसरा समूह", en: "Open another" },
  ];
  return (
    <>
      {code && (
        <p className="code-line">
          <Bi hi="समूह कोड" en="Group code" /> <b className="code-chip">{code}</b>
        </p>
      )}
      <div className="seg" role="tablist" aria-label="Group">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            <Bi hi={t.hi} en={t.en} />
          </button>
        ))}
      </div>
      <div role="tabpanel" className="mt-6">
        {tab === "members" ? <MembersTab members={members} demo={demo} /> : tab === "create" ? <CreateTab /> : <JoinTab />}
      </div>
    </>
  );
}
