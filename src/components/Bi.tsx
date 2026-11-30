import { formatIndian } from "@/lib/readback";

/**
 * Bilingual label. Hindi screen: Hindi primary with a small English line under it.
 * English screen (<html data-ui="en">): CSS hides the Hindi part and the English part becomes the label.
 */
export function Bi({ hi, en, className = "" }: { hi: React.ReactNode; en: React.ReactNode; className?: string }) {
  return (
    <span className={`bi ${className}`.trim()}>
      <span className="hi">{hi}</span>
      <span className="en" lang="en">{en}</span>
    </span>
  );
}

export function Rupees({ n, className = "" }: { n: number; className?: string }) {
  return <span className={`tabular-nums ${className}`}>₹{formatIndian(n)}</span>;
}
