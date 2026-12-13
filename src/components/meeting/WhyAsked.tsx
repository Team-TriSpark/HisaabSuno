import { Bi } from "@/components/Bi";
import type { WhyLine } from "@/lib/why-asked";

/** Collapsed "Why did it ask?" line: which rule fired, in plain words. Renders nothing without lines. */
export function WhyAsked({ lines, className = "" }: { lines: WhyLine[]; className?: string }) {
  if (lines.length === 0) return null;
  return (
    <details className={`why-asked mt-2 text-sm text-left ${className}`.trim()}>
      <summary className="cursor-pointer select-none font-semibold py-1">
        <Bi hi="क्यों पूछा?" en="Why did it ask?" />
      </summary>
      <ul className="mt-1 space-y-1 break-words">
        {lines.map((l, i) => (
          <li key={i}>
            <Bi hi={l.hi} en={l.en} />
          </li>
        ))}
      </ul>
    </details>
  );
}
