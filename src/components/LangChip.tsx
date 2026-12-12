import { langChipLabel } from "@/lib/lang-names";
import type { Lang } from "@/lib/types";

/** Small tag with a member's read-back language in its own script. Nothing for Hindi members. */
export function LangChip({ lang }: { lang: Lang }) {
  const label = langChipLabel(lang);
  if (!label) return null;
  return (
    <span className="lang-chip">
      <span className="sr-only">भाषा / Language: </span>
      <span lang={lang}>{label}</span>
    </span>
  );
}
