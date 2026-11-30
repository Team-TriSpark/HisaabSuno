"use client";

import { Bi } from "@/components/Bi";
import { MicIcon } from "@/components/Icons";

export function MicButton({
  listening,
  busy,
  disabled,
  onClick,
}: {
  listening: boolean;
  busy: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <div className="flex flex-col items-center">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={listening}
        aria-label={listening ? "रोकने के लिए दबाएँ / Tap to stop" : "बोलने के लिए दबाएँ / Tap to speak"}
        className={`mic flex h-32 w-32 items-center justify-center rounded-full border-4 transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
          listening
            ? "mic-listening border-turmeric bg-warn text-accent-ink"
            : busy
              ? "border-turmeric-soft bg-green-dark text-accent-ink"
              : "border-turmeric bg-green-deep text-accent-ink hover:bg-green-dark"
        }`}
      >
        {listening ? (
          <span className="flex h-10 items-center" aria-hidden>
            <span className="bar" />
            <span className="bar" />
            <span className="bar" />
            <span className="bar" />
          </span>
        ) : (
          <MicIcon size={52} />
        )}
      </button>
      <span className="mt-3 text-lg font-semibold text-green-dark">
        <Bi
          className="text-center"
          hi={listening ? "सुन रही हूँ… (रोकने के लिए दबाएँ)" : busy ? "बोल रही हूँ…" : "बोलने के लिए दबाएँ"}
          en={listening ? "Listening… tap to stop" : busy ? "Speaking…" : "Tap to speak"}
        />
      </span>
    </div>
  );
}
