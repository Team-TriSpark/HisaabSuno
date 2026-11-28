/** The app's few drawn icons: one stroke family, currentColor, always decorative (the label is beside them). */
type P = { size?: number; className?: string };

const base = (size: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  className,
});

export function MicIcon({ size = 24, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <rect x="9" y="2.5" width="6" height="12" rx="3" fill="currentColor" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3.5M8.5 21.5h7" />
    </svg>
  );
}

export function SpeakerIcon({ size = 22, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    </svg>
  );
}

export function WarnIcon({ size = 18, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)} strokeWidth={2.2}>
      <path d="M12 3.5 2.5 20h19z" />
      <path d="M12 10v4.5M12 17.2v.3" />
    </svg>
  );
}

export function LockIcon({ size = 22, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <rect x="5" y="10.5" width="14" height="10" rx="1.5" fill="currentColor" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

export function PrintIcon({ size = 22, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <path d="M7 9V3.5h10V9" />
      <rect x="3.5" y="9" width="17" height="8" rx="1.5" />
      <path d="M7 14.5h10v6H7z" fill="currentColor" />
    </svg>
  );
}
