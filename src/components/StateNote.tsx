import Link from "next/link";
import { Bi } from "./Bi";
import { OfflineIcon, SyncIcon, WarnIcon } from "./Icons";

export type NoteKind = "loading" | "empty" | "error" | "offline" | "soon";

const DEFAULTS: Record<NoteKind, { hi: string; en: string }> = {
  loading: { hi: "ला रहे हैं…", en: "Loading…" },
  empty: { hi: "अभी कुछ नहीं है", en: "Nothing here yet" },
  error: { hi: "कुछ गड़बड़ हुई। दोबारा कोशिश कीजिए।", en: "Something went wrong. Please try again." },
  offline: { hi: "इंटरनेट नहीं है। जुड़ते ही यह दिखेगा।", en: "No internet. This will show once you are back online." },
  soon: { hi: "यह हिस्सा जल्द आ रहा है। बाकी ऐप पूरा चलता है।", en: "This part is coming soon. The rest of the app works." },
};

/**
 * Every screen's non-happy states in one shape: an icon, a plain sentence, and (where it helps) one action.
 * The loading state is a quiet ruled skeleton of fixed height, so nothing jumps when the data lands.
 */
export function StateNote({
  kind,
  hi,
  en,
  onRetry,
  back = true,
}: {
  kind: NoteKind;
  hi?: string;
  en?: string;
  onRetry?: () => void;
  back?: boolean;
}) {
  const text = { hi: hi ?? DEFAULTS[kind].hi, en: en ?? DEFAULTS[kind].en };
  if (kind === "loading") {
    return (
      <div className="state-loading" role="status" aria-live="polite">
        <span className="visually-hidden">
          <Bi hi={text.hi} en={text.en} />
        </span>
        <span className="skel" />
        <span className="skel" />
        <span className="skel skel--short" />
      </div>
    );
  }
  return (
    <div className={`state-note state-note--${kind}`} role={kind === "error" ? "alert" : "status"}>
      {kind === "offline" ? <OfflineIcon size={28} /> : kind === "soon" ? <SyncIcon size={28} /> : <WarnIcon size={28} />}
      <p>
        <Bi hi={text.hi} en={text.en} />
      </p>
      <div className="state-actions">
        {onRetry && (kind === "error" || kind === "offline") && (
          <button type="button" className="btn btn-ghost" onClick={onRetry}>
            <SyncIcon /> <Bi hi="फिर कोशिश करें" en="Try again" />
          </button>
        )}
        {back && kind === "soon" && (
          <Link href="/" className="btn btn-ghost">
            <Bi hi="होम" en="Home" />
          </Link>
        )}
      </div>
    </div>
  );
}

/** Map an ApiResult failure to the right note kind. */
export function failKind(r: { missing: boolean; offline: boolean }): NoteKind {
  return r.missing ? "soon" : r.offline ? "offline" : "error";
}
