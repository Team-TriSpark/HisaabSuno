"use client";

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
          <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="9" y="2.5" width="6" height="12" rx="3" fill="currentColor" />
            <path d="M5 11a7 7 0 0 0 14 0" />
            <path d="M12 18v3.5M8.5 21.5h7" />
          </svg>
        )}
      </button>
      <span className="mt-3 text-lg font-semibold text-green-dark">
        {listening ? "सुन रही हूँ… (रोकने के लिए दबाएँ)" : busy ? "बोल रही हूँ…" : "बोलने के लिए दबाएँ"}
        <span className="en text-center">{listening ? "Listening… tap to stop" : busy ? "Speaking…" : "Tap to speak"}</span>
      </span>
    </div>
  );
}
