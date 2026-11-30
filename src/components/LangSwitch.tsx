"use client";

import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { getUiLang, setUiLang, type UiLang } from "@/lib/ui-lang";

const subscribe = (cb: () => void) => {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-ui"] });
  return () => mo.disconnect();
};

/** Screen language switch: हिंदी (Hindi with English hints) or English (English only, English read-back). */
export function LangSwitch() {
  const router = useRouter();
  const lang = useSyncExternalStore<UiLang>(subscribe, getUiLang, () => "hi");
  const pick = (l: UiLang) => {
    if (l === lang) return;
    setUiLang(l);
    // server-built text (read-back sentences, page titles) follows on the next render
    router.refresh();
  };
  return (
    <div className="lang-switch" role="group" aria-label="Language / भाषा">
      <button type="button" aria-pressed={lang === "hi"} onClick={() => pick("hi")} lang="hi" aria-label="हिंदी">
        हिं
      </button>
      <button type="button" aria-pressed={lang === "en"} onClick={() => pick("en")} lang="en" aria-label="English">
        EN
      </button>
    </div>
  );
}
