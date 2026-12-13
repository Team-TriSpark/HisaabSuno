"use client";

import { Bi } from "./Bi";

/** Small inline confirm before one member's balance is read aloud. Not a browser confirm(). */
export function PrivacyPrompt({ nameHi, nameEn, onChoose }: { nameHi: string; nameEn: string; onChoose: (speak: boolean) => void }) {
  return (
    <div role="group" aria-label="Privacy" className="mt-3 flex flex-col gap-3">
      <p className="mtg-status" data-tone="warn" aria-live="polite">
        <Bi
          hi={`${nameHi} जी का हिसाब ज़ोर से सुनाएँ? आस-पास लोग सुन सकते हैं।`}
          en={`Read ${nameEn}'s balance aloud? People nearby may hear it.`}
        />
      </p>
      <div className="flex flex-col gap-2 min-[400px]:flex-row">
        <button type="button" className="btn btn-primary on-dark flex-1" onClick={() => onChoose(true)}>
          <Bi hi="हाँ, सुनाएँ" en="Yes, read it" />
        </button>
        <button type="button" className="btn btn-reject flex-1" onClick={() => onChoose(false)}>
          <Bi hi="सिर्फ़ स्क्रीन पर दिखाएँ" en="Show on screen only" />
        </button>
      </div>
    </div>
  );
}
