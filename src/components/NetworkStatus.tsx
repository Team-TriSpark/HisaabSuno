"use client";

import { useEffect, useState } from "react";
import { Bi } from "./Bi";
import { useOnline } from "./hooks";
import { CrossIcon, OfflineIcon, SyncIcon, WarnIcon } from "./Icons";
import type { QueueCounts, QueuedSave } from "@/lib/offline/queue";
import { dismiss, flushNow, subscribe } from "@/lib/offline/sync";

/**
 * One strip at the top of every screen, shown only when it matters:
 *  - offline: voice needs internet; typing and the keypad still work and entries stay on the phone
 *  - entries waiting to sync ("3 entries waiting to sync"), sent on `online` and at app start
 *  - entries the server refused while syncing, by name, until she dismisses them
 * Also registers the service worker (production builds only).
 */
const WARM_EVERY_MS = 5 * 60 * 1000;

/**
 * While online, ask the service worker to keep a copy of every screen a meeting needs: home, members, each passbook,
 * registers, loans, score, the open meeting and the offline-start page. Then they all open with no network, even ones
 * never visited. At most every 5 minutes per tab (about 20 small requests).
 */
async function warmOfflineCopy(): Promise<void> {
  try {
    if (!navigator.onLine || !("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    const last = Number(sessionStorage.getItem("hs-warm") || 0);
    if (Date.now() - last < WARM_EVERY_MS) return;
    sessionStorage.setItem("hs-warm", String(Date.now()));
    const reg = await navigator.serviceWorker.ready;
    const r = await fetch("/api/group");
    if (!r.ok) return;
    const o = (await r.json()) as { members?: { id: number }[]; openMeeting?: { id: number } | null };
    const urls = ["/", "/group", "/members", "/meetings", "/loans", "/score", "/meeting/offline", "/api/group"];
    if (o.openMeeting) urls.push(`/meeting/${o.openMeeting.id}`);
    for (const m of o.members ?? []) urls.push(`/members/${m.id}`);
    reg.active?.postMessage({ type: "warm", urls });
  } catch {
    /* best effort */
  }
}

export function NetworkStatus() {
  const online = useOnline();
  const [c, setC] = useState<QueueCounts>({ waiting: 0, failed: 0 });
  const [failed, setFailed] = useState<QueuedSave[]>([]);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const off = subscribe((counts, items) => {
      setC(counts);
      setFailed(items.filter((q) => q.status === "failed"));
    });
    const go = () => {
      setSyncing(true);
      void flushNow().finally(() => setSyncing(false));
    };
    if (navigator.onLine) go();
    window.addEventListener("online", go);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* no offline shell; the app still works online */
      });
    }
    void warmOfflineCopy();
    window.addEventListener("hs:synced", warmOfflineCopy);
    return () => {
      off();
      window.removeEventListener("online", go);
      window.removeEventListener("hs:synced", warmOfflineCopy);
    };
  }, []);

  if (online && c.waiting === 0 && c.failed === 0) return <div className="net no-print" aria-live="polite" />;

  return (
    <div className="net no-print" aria-live="polite">
      {!online && (
        <div className="net-strip net-strip--offline" role="status">
          <OfflineIcon />
          <span>
            <Bi
              hi="इंटरनेट नहीं है। बोलकर एंट्री के लिए इंटरनेट चाहिए; टाइप करके या कीपैड से मीटिंग चलती रहेगी, एंट्री फ़ोन में सेव होगी।"
              en="No internet. Voice needs internet; typing and the keypad still work, and entries are kept on this phone."
            />
          </span>
        </div>
      )}
      {c.waiting > 0 && (
        <div className="net-strip net-strip--wait">
          <SyncIcon className={syncing && online ? "spin" : undefined} />
          <span className="min-w-0 flex-1">
            <Bi
              hi={`${c.waiting} एंट्री फ़ोन में हैं, भेजनी बाकी`}
              en={`${c.waiting} ${c.waiting === 1 ? "entry" : "entries"} waiting to sync`}
            />
          </span>
          {online && (
            <button
              type="button"
              className="net-btn"
              onClick={() => {
                setSyncing(true);
                void flushNow().finally(() => setSyncing(false));
              }}
            >
              <Bi hi="अभी भेजें" en="Send now" />
            </button>
          )}
        </div>
      )}
      {failed.map((q) => (
        <div key={q.clientId} className="net-strip net-strip--fail" role="alert">
          <WarnIcon />
          <span className="min-w-0 flex-1">
            <Bi
              hi={`${q.label ?? "एक सदस्य"} की एंट्री सेव नहीं हुई। मीटिंग में दोबारा बोलिए।`}
              en={`${q.labelEn ?? q.label ?? "One member"}: entry not saved (${q.error ?? "refused"}). Enter it again in the meeting.`}
            />
          </span>
          <button type="button" className="net-btn" aria-label="ठीक है / Dismiss" onClick={() => void dismiss(q.clientId)}>
            <CrossIcon size={18} />
          </button>
        </div>
      ))}
    </div>
  );
}
