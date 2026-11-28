"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bi } from "./Bi";
import { MicIcon } from "./Icons";

export function StartMeetingButton({ resume }: { resume?: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function start() {
    setBusy(true);
    setErr("");
    try {
      if (resume) {
        router.push(`/meeting/${resume}`);
        return;
      }
      const r = await fetch("/api/meetings", { method: "POST" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "error");
      router.push(`/meeting/${j.meeting.id}`);
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
      setBusy(false);
    }
  }

  return (
    <div>
      <button type="button" onClick={start} disabled={busy} className="btn btn-primary on-dark w-full !min-h-16 text-lg">
        <MicIcon size={28} />
        {resume ? <Bi hi="मीटिंग जारी रखें" en="Resume meeting" /> : <Bi hi="मीटिंग शुरू करें" en="Start meeting" />}
      </button>
      {err && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {err}
        </p>
      )}
    </div>
  );
}

export function ResetDemoButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function reset() {
    setBusy(true);
    await fetch("/api/reset", { method: "POST" });
    setBusy(false);
    setConfirming(false);
    router.refresh();
  }

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className="btn btn-danger-ghost w-full">
        <Bi hi="डेमो रीसेट करें" en="Reset demo" />
      </button>
    );
  }
  return (
    <div className="well" role="alertdialog" aria-label="Reset demo">
      <p className="mb-3 text-sm">
        सारा डेटा मिटाकर डेमो वापस लाएँ?
        <span className="en">Erase everything and restore the demo group?</span>
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={reset} disabled={busy} className="btn btn-primary on-dark flex-1">
          <Bi hi="हाँ, रीसेट" en="Yes, reset" />
        </button>
        <button type="button" onClick={() => setConfirming(false)} className="btn btn-ghost flex-1">
          <Bi hi="रहने दें" en="Cancel" />
        </button>
      </div>
    </div>
  );
}
