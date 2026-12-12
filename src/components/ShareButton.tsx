"use client";

import { useState } from "react";
import { Bi } from "./Bi";
import { ShareIcon } from "./Icons";
import { api } from "@/lib/client/api";
import { whatsappUrl } from "@/lib/client/view";

type State = { kind: "idle" } | { kind: "busy" } | { kind: "ready"; url: string } | { kind: "fail"; hi: string; en: string };

/**
 * "WhatsApp पर भेजें": a read-only link to her passbook that she (or her family) can open and hear in her own
 * language. Uses the phone's share sheet where there is one, else opens WhatsApp with the message ready.
 */
export function ShareButton({ memberId, name }: { memberId: number; name: { hi: string; en: string } }) {
  const [st, setSt] = useState<State>({ kind: "idle" });

  async function share() {
    setSt({ kind: "busy" });
    const r = await api.share(memberId);
    if (!r.ok) {
      setSt(
        r.missing
          ? { kind: "fail", hi: "पासबुक भेजना जल्द आ रहा है। अभी 'सुनिए' दबाकर सुनाइए।", en: "Sharing is coming soon. Use Listen for now." }
          : r.offline
            ? { kind: "fail", hi: "इंटरनेट नहीं है। इंटरनेट आने पर भेजिए।", en: "No internet. Share once you are online." }
            : { kind: "fail", hi: "लिंक नहीं बन पाया, फिर दबाइए।", en: "Could not make the link. Tap again." },
      );
      return;
    }
    const url = r.data.url.startsWith("/") ? `${window.location.origin}${r.data.url}` : r.data.url;
    const text = `${name.hi} की पासबुक (हिसाब सुनो)`;
    setSt({ kind: "ready", url });
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: text, text, url });
        return;
      } catch {
        /* cancelled or blocked: the WhatsApp link below still works */
      }
    } else {
      window.open(whatsappUrl(text, url), "_blank", "noopener");
    }
  }

  return (
    <div className="share">
      <button type="button" className="btn btn-ghost w-full !min-h-14" onClick={() => void share()} disabled={st.kind === "busy"}>
        <ShareIcon /> <Bi hi="पासबुक WhatsApp पर भेजें" en="Send passbook on WhatsApp" />
      </button>
      <div aria-live="polite">
        {st.kind === "ready" && (
          <p className="share-ready">
            <a href={whatsappUrl(`${name.hi} की पासबुक (हिसाब सुनो)`, st.url)} target="_blank" rel="noopener noreferrer" className="mtg-textlink !items-start">
              <Bi hi="WhatsApp खोलें" en="Open WhatsApp" />
            </a>
            <span className="share-note">
              <Bi hi="लिंक 30 दिन चलेगा। इसमें सिर्फ़ देखना और सुनना है, बदलना नहीं।" en="The link works for 30 days. It is read-only: view and listen, nothing else." />
            </span>
          </p>
        )}
        {st.kind === "fail" && (
          <p className="well well--warn mt-2 text-sm">
            <span>
              <Bi hi={st.hi} en={st.en} />
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
