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

/** The HisaabSuno logo: an open ledger with sound waves rising from its spine ("the book speaks").
 *  Full colour, not currentColor. Source of truth: src/app/icon.svg. */
export function LogoMark({ size = 48, className }: P) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 64 64" className={className}>
      <rect width="64" height="64" rx="15" fill="#1d5a3a" />
      <path d="M9 41C16 37.5 25 37.5 31 41V53C25 49.5 16 49.5 9 53Z" fill="#fbf5e6" />
      <path d="M33 41C39 37.5 48 37.5 55 41V53C48 49.5 39 49.5 33 53Z" fill="#fbf5e6" />
      <path
        d="M13 45.4C18 43.6 23 43.6 27 45.4M13 49C18 47.2 23 47.2 27 49M37 45.4C41 43.6 46 43.6 51 45.4M37 49C41 47.2 46 47.2 51 49"
        fill="none" stroke="#1d5a3a" strokeOpacity=".45" strokeWidth="1.3" strokeLinecap="round"
      />
      <circle cx="32" cy="37" r="2.4" fill="#e5a00d" />
      <path
        d="M25.11 35.21A9 9 0 0 1 38.89 35.21M20.51 31.36A15 15 0 0 1 43.49 31.36M16.09 27.5A21 21 0 0 1 47.91 27.5"
        fill="none" stroke="#e5a00d" strokeWidth="3.4" strokeLinecap="round"
      />
    </svg>
  );
}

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

export function SpeakerOffIcon({ size = 22, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
      <path d="M16 9.5l5 5M21 9.5l-5 5" />
    </svg>
  );
}

export function StopIcon({ size = 22, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <rect x="6.5" y="6.5" width="11" height="11" rx="1.5" fill="currentColor" />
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

/* ---- Round 3: the home tiles and new screens (same stroke family, semi-realistic objects, not abstract glyphs) ---- */

/** Passbook: a small bound book with a rupee mark. */
export function PassbookIcon({ size = 32, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <path d="M5 3.5h11.5a2 2 0 0 1 2 2V20.5H7a2 2 0 0 1-2-2z" />
      <path d="M5 18.5a2 2 0 0 1 2-2h11.5" />
      <path d="M9.5 7h5M9.5 9h5M9.5 7c2.4 0 2.4 3.5 0 3.5H9l3.5 3" />
    </svg>
  );
}

/** Register: a ruled ledger page. */
export function RegisterIcon({ size = 32, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <rect x="4" y="3" width="16" height="18" rx="1.5" />
      <path d="M8 3v18M4 8h16M11 12h6M11 15.5h6M11 19h4" />
    </svg>
  );
}

/** Score: a ribbon medal (bank-ready). */
export function ScoreIcon({ size = 32, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <circle cx="12" cy="9" r="5.5" />
      <path d="M8.5 13.5 7 21l5-2.5 5 2.5-1.5-7.5" />
      <path d="m10 9 1.5 1.5L14.5 7.5" />
    </svg>
  );
}

/** Loans: a hand receiving a coin. */
export function LoanIcon({ size = 32, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <circle cx="15.5" cy="6.5" r="3.5" fill="currentColor" />
      <path d="M2.5 14.5h3l3.5-1.5h4.5a1.5 1.5 0 0 1 0 3H10" />
      <path d="M13 16l5-2.2a1.6 1.6 0 0 1 1.8 2.5L15 20.5H5.5l-3-1" />
    </svg>
  );
}

/** Group: three women, heads and shoulders. */
export function GroupIcon({ size = 32, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <circle cx="12" cy="7" r="3" />
      <path d="M6.5 20a5.5 5.5 0 0 1 11 0" />
      <circle cx="5" cy="9.5" r="2.2" />
      <path d="M1.5 19a3.6 3.6 0 0 1 4.6-4" />
      <circle cx="19" cy="9.5" r="2.2" />
      <path d="M22.5 19a3.6 3.6 0 0 0-4.6-4" />
    </svg>
  );
}

/** CRP view: a map pin. */
export function VisitIcon({ size = 32, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <path d="M12 21s6-5.6 6-10.5a6 6 0 0 0-12 0C6 15.4 12 21 12 21z" />
      <circle cx="12" cy="10.5" r="2.2" fill="currentColor" />
    </svg>
  );
}

export function CoinIcon({ size = 24, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <circle cx="12" cy="12" r="9" fill="currentColor" />
      <path d="M9.5 8h5M9.5 9.8h5M9.5 8c2.6 0 2.6 3.5 0 3.5H9l4 4.5" stroke="var(--color-paper)" />
    </svg>
  );
}

/** The group's cash box, with its coin slot. */
export function BoxIcon({ size = 40, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <path d="M3 10h18v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
      <path d="M2 7h20v3H2z" fill="currentColor" />
      <path d="M9.5 8.5h5" stroke="var(--color-paper)" strokeWidth={1.6} />
      <path d="M10 14.5h4" />
    </svg>
  );
}

export function ShareIcon({ size = 22, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <circle cx="18" cy="5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="19" r="2.5" />
      <path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
    </svg>
  );
}

export function OfflineIcon({ size = 20, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <path d="M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0" />
      <circle cx="12" cy="19" r="1" fill="currentColor" />
      <path d="M3 3l18 18" />
    </svg>
  );
}

export function SyncIcon({ size = 18, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <path d="M20 12a8 8 0 0 1-14.3 4.9M4 12A8 8 0 0 1 18.3 7.1" />
      <path d="M18.5 3v4.3h-4.3M5.5 21v-4.3h4.3" />
    </svg>
  );
}

export function CheckIcon({ size = 22, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)} strokeWidth={2.6}>
      <path d="m4.5 12.5 5 5 10-11" />
    </svg>
  );
}

export function CrossIcon({ size = 22, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)} strokeWidth={2.6}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export function DownloadIcon({ size = 22, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <path d="M12 3.5v11M7 10l5 5 5-5M4.5 20.5h15" />
    </svg>
  );
}

export function SealIcon({ size = 20, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)}>
      <path d="M12 2.5 19.5 5.5v6c0 4.6-3.2 8.3-7.5 10-4.3-1.7-7.5-5.4-7.5-10v-6z" />
      <path d="m8.5 12 2.5 2.5 4.5-5" />
    </svg>
  );
}

export function PlusIcon({ size = 22, className }: P) {
  return (
    <svg aria-hidden="true" {...base(size, className)} strokeWidth={2.4}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
