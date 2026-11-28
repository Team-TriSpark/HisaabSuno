import { formatIndian } from "@/lib/readback";

/** Bilingual label: Hindi primary, small English line under it. */
export function Bi({ hi, en, className = "" }: { hi: React.ReactNode; en: string; className?: string }) {
  return (
    <span className={className}>
      {hi}
      <span className="en" lang="en">{en}</span>
    </span>
  );
}

export function Rupees({ n, className = "" }: { n: number; className?: string }) {
  return <span className={`tabular-nums ${className}`}>₹{formatIndian(n)}</span>;
}
