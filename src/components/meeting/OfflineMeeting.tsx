"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bi } from "@/components/Bi";
import { MeetingScreen } from "./MeetingScreen";
import { queuedFor } from "@/lib/offline/sync";
import type { GroupInfo, RosterMember } from "@/lib/types";

type Overview = { group: GroupInfo; members: RosterMember[]; openMeeting: { id: number } | null };

/**
 * /meeting/offline: a meeting started with no network. The group and roster come from the copy of /api/group the
 * service worker kept, the parser runs on the phone, and every confirmed entry waits in the phone's queue under
 * meeting 0. When the net is back the queue asks the server for today's meeting (startMeeting resumes an open one or
 * opens a new one), sends the entries into it, and this page moves to the real meeting.
 */
export function OfflineMeeting() {
  const router = useRouter();
  const [data, setData] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/group")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(async (o: Overview) => {
        if (!alive) return;
        // online with nothing waiting from an offline start: just open the real meeting
        if (navigator.onLine && o.openMeeting && (await queuedFor(0)).length === 0) return router.replace(`/meeting/${o.openMeeting.id}`);
        setData(o);
      })
      .catch(() => alive && setFailed(true));
    // after a sync, follow the entries to the meeting they landed in
    const onSynced = async () => {
      if (!navigator.onLine || (await queuedFor(0)).length) return;
      const r = await fetch("/api/group").catch(() => null);
      const o = r?.ok ? ((await r.json()) as Overview) : null;
      if (o?.openMeeting) router.replace(`/meeting/${o.openMeeting.id}`);
    };
    window.addEventListener("hs:synced", onSynced);
    return () => {
      alive = false;
      window.removeEventListener("hs:synced", onSynced);
    };
  }, [router]);

  if (failed)
    return (
      <div className="page">
        <p className="well well--warn mt-6" role="alert">
          <Bi
            hi="इस फ़ोन पर समूह की सूची सेव नहीं है। एक बार नेट के साथ ऐप खोलें, फिर बिना नेट के भी मीटिंग चलेगी।"
            en="The member list is not saved on this phone yet. Open the app once with internet; after that meetings work offline."
          />
        </p>
      </div>
    );
  if (!data)
    return (
      <div className="page">
        <p className="mt-6 text-muted">
          <Bi hi="मीटिंग खुल रही है…" en="Opening the meeting…" />
        </p>
      </div>
    );
  return <MeetingScreen meetingId={0} group={data.group} members={data.members} initialEntries={[]} />;
}
