import Link from "next/link";
import { Bi } from "./Bi";
import { LogoMark } from "./Icons";
import { LangSwitch } from "./LangSwitch";

export function Shell({
  children,
  title,
  back,
  wide = false,
  doc = false,
}: {
  children: React.ReactNode;
  title?: { hi: string; en: string };
  back?: string;
  wide?: boolean;
  /** a document page (minutes): a centred paper sheet on a laptop, narrower than `wide` so lines stay readable */
  doc?: boolean;
}) {
  return (
    <div className={`page${wide ? " page--wide" : ""}${doc ? " page--doc" : ""}`}>
      <header className="no-print mtg-bar page-bar">
        {back ? (
          <Link href={back} aria-label="वापस / Back" className="mtg-back">
            ←
          </Link>
        ) : (
          <Link href="/" aria-label="HisaabSuno home" className="mark">
            <LogoMark size={48} />
          </Link>
        )}
        <div className="min-w-0">
          {title ? (
            <h1 className="truncate !text-xl text-green-dark">
              <Bi hi={title.hi} en={title.en} />
            </h1>
          ) : (
            <div className="font-display text-xl font-bold leading-tight text-green-dark">
              <Bi hi="हिसाब सुनो" en={<>HisaabSuno<span className="tagline"> · voice meeting book</span></>} />
            </div>
          )}
        </div>
        <LangSwitch />
      </header>
      {children}
    </div>
  );
}
