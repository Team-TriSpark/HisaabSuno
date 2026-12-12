"use client";

import { useRef } from "react";
import { Bi } from "@/components/Bi";
import { MicIcon } from "@/components/Icons";
import { useMicLevel } from "./useMicLevel";

/**
 * The one mic. While listening, a turmeric ring follows her voice level (live, from the mic) or, where the
 * level cannot be read, breathes out on a steady pulse. Labels say what a tap will do.
 */
export function MicButton({
  listening,
  busy,
  disabled,
  onClick,
  size = "lg",
  idleLabel,
}: {
  listening: boolean;
  busy: boolean;
  disabled?: boolean;
  onClick: () => void;
  size?: "lg" | "md";
  idleLabel?: { hi: string; en: string };
}) {
  const ringRef = useRef<HTMLSpanElement>(null);
  const mode = useMicLevel(ringRef, listening);
  const idle = idleLabel ?? { hi: "बोलने के लिए दबाएँ", en: "Tap to speak" };
  return (
    <div className={`mic-wrap mic-wrap--${size}`}>
      <span className="mic-holder">
        <span ref={ringRef} aria-hidden className={`mic-level${listening ? (mode === "live" ? " is-live" : " is-pulse") : ""}`} />
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          aria-pressed={listening}
          aria-label={listening ? "रोकने के लिए दबाएँ / Tap to stop" : `${idle.hi} / ${idle.en}`}
          className={`mic mic--${size} ${listening ? "is-listening" : busy ? "is-busy" : ""}`}
        >
          {listening ? (
            <span className="flex h-10 items-center" aria-hidden>
              <span className="bar" />
              <span className="bar" />
              <span className="bar" />
              <span className="bar" />
            </span>
          ) : (
            <MicIcon size={size === "lg" ? 52 : 34} />
          )}
        </button>
      </span>
      <span className="mic-caption">
        <Bi
          className="text-center"
          hi={listening ? "सुन रही हूँ… (रोकने के लिए दबाएँ)" : busy ? "बोल रही हूँ…" : idle.hi}
          en={listening ? "Listening… tap to stop" : busy ? "Speaking…" : idle.en}
        />
      </span>
    </div>
  );
}
