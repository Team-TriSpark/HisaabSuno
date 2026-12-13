"use client";

import { useState } from "react";
import { Bi } from "@/components/Bi";
import "./receipt.css";

type Out = { ok: boolean; reason: string; entry?: { savings: number; instalment: number } } | { error: string };

/** "Check a receipt": type the 6 digits from a member's slip; the server checks it against the latest entry and the whole book. */
export function CheckReceipt({ memberId, meetings }: { memberId: number; meetings: Array<{ id: number; date: string }> }) {
  const [meetingId, setMeetingId] = useState<number | "">(meetings[0]?.id ?? "");
  const [code, setCode] = useState("");
  const [out, setOut] = useState<Out | null>(null);
  const [busy, setBusy] = useState(false);

  async function check(e: React.FormEvent) {
    e.preventDefault();
    if (meetingId === "") return;
    setBusy(true);
    try {
      const r = await fetch("/api/group/verify-receipt", { method: "POST", body: JSON.stringify({ memberId, meetingId, code }) });
      setOut((await r.json()) as Out);
    } catch {
      setOut({ error: "No network" });
    } finally {
      setBusy(false);
    }
  }

  if (meetings.length === 0) return null;
  return (
    <form className="rc-box" onSubmit={check} aria-label="Check a receipt">
      <h2>
        <Bi hi="रसीद जाँचिए" en="Check a receipt" />
      </h2>
      <div className="rc-row">
        <select value={meetingId} onChange={(e) => setMeetingId(Number(e.target.value))} aria-label="Meeting">
          {meetings.map((m) => (
            <option key={m.id} value={m.id}>
              {m.date.split("-").reverse().join("/")}
            </option>
          ))}
        </select>
        <input inputMode="numeric" pattern="[0-9 ]*" maxLength={7} placeholder="000 000" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Receipt number" />
        <button type="submit" className="btn btn-primary" disabled={busy || code.replace(/\D/g, "").length !== 6}>
          <Bi hi="जाँचें" en="Check" />
        </button>
      </div>
      {out && (
        <p role="status" className={"error" in out ? "rc-bad" : out.ok ? "rc-ok" : "rc-bad"}>
          {"error" in out ? out.error : out.ok ? <Bi hi="सही: रसीद इस एंट्री से मिलती है" en="Valid: the receipt matches this entry" /> : <Bi hi="यह रसीद मेल नहीं खाती" en={out.reason} />}
        </p>
      )}
    </form>
  );
}
