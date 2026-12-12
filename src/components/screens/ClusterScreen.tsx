"use client";

import { useCallback, useEffect, useState } from "react";
import { Bi } from "@/components/Bi";
import { useSay } from "@/components/hooks";
import { CheckIcon, SpeakerIcon, WarnIcon } from "@/components/Icons";
import { failKind, StateNote, type NoteKind } from "@/components/StateNote";
import { api, type ClusterGroup } from "@/lib/client/api";
import { sortForVisits, visitReasons } from "@/lib/client/view";

const dateLabel = (iso: string | null) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "–");

/**
 * The CRP's list: every group she looks after, the ones that need a visit first, each with its reasons in
 * plain words (cash did not match, instalments behind, no meeting for weeks, low score). Read-only.
 */
export function ClusterScreen() {
  const [groups, setGroups] = useState<ClusterGroup[] | null>(null);
  const [fail, setFail] = useState<NoteKind | null>(null);
  const { say } = useSay();

  const load = useCallback(async () => {
    setFail(null);
    const r = await api.cluster();
    if (r.ok) setGroups(r.data.groups);
    else setFail(failKind(r));
  }, []);

  useEffect(() => {
    let alive = true;
    void api.cluster().then((r) => {
      if (!alive) return;
      if (r.ok) setGroups(r.data.groups);
      else setFail(failKind(r));
    });
    return () => {
      alive = false;
    };
  }, []);

  if (fail) {
    return fail === "soon" ? (
      <StateNote kind="soon" hi="सीआरपी व्यू जल्द आ रहा है: आपके सारे समूह, पहले वो जिन्हें मिलने जाना है।" en="The CRP view is coming soon: all your groups, the ones needing a visit first." />
    ) : (
      <StateNote kind={fail} onRetry={load} />
    );
  }
  if (!groups) return <StateNote kind="loading" />;
  if (groups.length === 0) return <StateNote kind="empty" hi="अभी कोई समूह नहीं।" en="No groups yet." />;

  const sorted = sortForVisits(groups);
  const needVisit = sorted.filter((g) => visitReasons(g).length > 0);

  async function listen() {
    if (!needVisit.length) {
      await say("सब समूह ठीक चल रहे हैं।", "All groups are doing well.");
      return;
    }
    const top = needVisit.slice(0, 3);
    await say(
      `${needVisit.length} समूहों से मिलना है। पहले ${top.map((g) => `${g.name}: ${visitReasons(g)[0].hi}`).join("। फिर ")}।`,
      `${needVisit.length} groups need a visit. First ${top.map((g) => `${g.name}: ${visitReasons(g)[0].en}`).join(". Then ")}.`,
    );
  }

  return (
    <>
      <div className="cluster-top">
        <p className="cluster-sum">
          <Bi hi={`${groups.length} समूह, ${needVisit.length} को मिलने जाना है`} en={`${groups.length} groups, ${needVisit.length} need a visit`} />
        </p>
        <button type="button" className="btn btn-ghost" onClick={() => void listen()}>
          <SpeakerIcon /> <Bi hi="सुनाओ" en="Listen" />
        </button>
      </div>
      <ol className="cluster">
        {sorted.map((g, i) => {
          const reasons = visitReasons(g);
          return (
            <li key={g.id} className="cl-row" data-need={reasons.length > 0} data-own={g.own}>
              <span className="cl-rank" aria-hidden>
                {i + 1}
              </span>
              <div className="min-w-0">
                <div className="cl-head">
                  <span className="cl-name">{g.name}</span>
                  {g.grade && (
                    <span className="cl-grade" data-grade={g.grade} aria-label={`Grade ${g.grade}`}>
                      {g.grade}
                    </span>
                  )}
                </div>
                <p className="cl-meta">
                  {g.village ? `${g.village}, ` : ""}
                  <Bi hi={`आखिरी मीटिंग ${dateLabel(g.lastMeeting)}`} en={`Last meeting ${dateLabel(g.lastMeeting)}`} />
                  {g.score !== null && (
                    <>
                      {", "}
                      <Bi hi={`स्कोर ${g.score}`} en={`score ${g.score}`} />
                    </>
                  )}
                  {g.own && (
                    <>
                      {" "}
                      <b className="cl-own">
                        <Bi hi="(आपका समूह)" en="(your group)" />
                      </b>
                    </>
                  )}
                </p>
                {reasons.length ? (
                  <ul className="cl-reasons">
                    {reasons.map((r, k) => (
                      <li key={k}>
                        <WarnIcon size={16} /> <Bi hi={r.hi} en={r.en} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="cl-ok">
                    <CheckIcon size={16} /> <Bi hi="सब ठीक" en="All well" />
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}
