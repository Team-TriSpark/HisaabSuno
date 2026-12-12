"use client";

import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { getUiLang, setUiLang, type UiLang } from "@/lib/ui-lang";

const subscribe = (cb: () => void) => {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-ui"] });
  return () => mo.disconnect();
};

/**
 * Screen language switch: हिंदी (Hindi with English hints) or English (English only, English read-back).
 * `full` spells the names out (the first-visit intro); `onPick` runs after the switch.
 */
export function LangSwitch({ full = false, onPick }: { full?: boolean; onPick?: (l: UiLang) => void } = {}) {
  const router = useRouter();
  const lang = useSyncExternalStore<UiLang>(subscribe, getUiLang, () => "hi");
  const pick = (l: UiLang) => {
    if (l === lang) return;
    setUiLang(l);
    // server-built text (read-back sentences, page titles) follows on the next render
    router.refresh();
    onPick?.(l);
  };
  return (
    <div className={`lang-switch${full ? " lang-switch--full" : ""}`} role="group" aria-label="Language / भाषा" data-tour={full ? undefined : "lang"}>
      <button type="button" aria-pressed={lang === "hi"} onClick={() => pick("hi")} lang="hi" aria-label="हिंदी">
        {full ? "हिंदी" : "हिं"}
      </button>
      <button type="button" aria-pressed={lang === "en"} onClick={() => pick("en")} lang="en" aria-label="English">
        {full ? "English" : "EN"}
      </button>
    </div>
  );
}
