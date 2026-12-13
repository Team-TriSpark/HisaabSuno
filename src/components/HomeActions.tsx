"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bi } from "./Bi";
import { MicIcon } from "./Icons";
import { clearQueue } from "@/lib/offline/sync";

/** Open the meeting: resume the open one, or start today's. Returns the meeting id. Throws "offline" with no network. */
export async function startOrResume(resume?: number): Promise<number> {
  if (resume) return resume;
  // no network: start the meeting on the phone (/meeting/offline, meeting 0); it syncs into a real one later
  if (typeof navigator !== "undefined" && navigator.onLine === false) return 0;
  let r: Response;
  try {
    r = await fetch("/api/meetings", { method: "POST" });
  } catch {
    return 0;
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "error");
  return j.meeting.id as number;
}

/** The home screen's one big action: a large round mic with the words under it. */
export function StartMeetingButton({ resume }: { resume?: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<"" | "offline" | "error">("");

  async function start() {
    setBusy(true);
    setErr("");
    try {
      const id = await startOrResume(resume);
      const to = id > 0 ? `/meeting/${id}` : "/meeting/offline";
      // offline, a full page load: the service worker answers with the copy saved on the phone
      if (navigator.onLine) router.push(to);
      else window.location.assign(to);
    } catch (e) {
      setErr(e instanceof Error && e.message === "offline" ? "offline" : "error");
      setBusy(false);
    }
  }

  return (
    <div className="start">
      <button type="button" onClick={start} disabled={busy} className="start-btn" aria-describedby="start-hint">
        <span className="start-disc" aria-hidden>
          <MicIcon size={56} />
        </span>
        <span className="start-label">
          {resume ? <Bi hi="मीटिंग जारी रखें" en="Resume meeting" /> : <Bi hi="मीटिंग शुरू करें" en="Start meeting" />}
        </span>
      </button>
      <p id="start-hint" className="start-hint">
        {busy ? (
          <Bi hi="मीटिंग खुल रही है…" en="Opening the meeting…" />
        ) : (
          <Bi hi={<>फिर बोलिए: &ldquo;सौ बचत, पाँच सौ किस्त&rdquo;</>} en={<>Then say: &ldquo;100 savings, 500 instalment&rdquo;</>} />
        )}
      </p>
      {err && (
        <p role="alert" className="well well--warn mt-2 text-sm">
          <span>
            {err === "offline" ? (
              <Bi hi="इंटरनेट नहीं है, नई मीटिंग नहीं खुल सकती। इंटरनेट आने पर फिर दबाइए।" en="No internet: a new meeting cannot be opened. Tap again once you are online." />
            ) : (
              <Bi hi="मीटिंग नहीं खुल पाई, फिर दबाइए।" en="Could not open the meeting. Tap again." />
            )}
          </span>
        </p>
      )}
    </div>
  );
}

export function ResetDemoButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);

  async function reset() {
    setBusy(true);
    setFailed(false);
    try {
      const r = await fetch("/api/reset", { method: "POST" });
      if (!r.ok) throw new Error(`reset ${r.status}`);
      // saves still waiting on this phone belong to the old demo: they must not sync into the new one
      await clearQueue().catch(() => {});
      setConfirming(false);
      router.refresh();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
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
        <Bi hi="सारा डेटा मिटाकर डेमो वापस लाएँ?" en="Erase everything and restore the demo group?" />
      </p>
      {failed && (
        <p role="alert" className="mb-3 text-sm font-semibold text-warn">
          <Bi hi="रीसेट नहीं हो पाया, फिर दबाइए।" en="Could not reset. Tap again." />
        </p>
      )}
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
