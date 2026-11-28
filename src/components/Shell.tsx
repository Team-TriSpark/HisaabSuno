import Link from "next/link";
import { Bi } from "./Bi";

export function Shell({
  children,
  title,
  back,
  wide = false,
}: {
  children: React.ReactNode;
  title?: { hi: string; en: string };
  back?: string;
  wide?: boolean;
}) {
  return (
    <div className={`mx-auto min-h-dvh w-full ${wide ? "max-w-[900px]" : "max-w-[480px]"} px-4 pb-24 pt-3`}>
      <header className="no-print mb-4 flex items-center gap-3">
        {back ? (
          <Link href={back} aria-label="वापस / Back" className="btn btn-ghost !min-h-12 !w-12 !rounded-full !p-0 text-xl">
            ←
          </Link>
        ) : (
          <Link href="/" aria-label="HisaabSuno home" className="flex h-12 w-12 items-center justify-center rounded-2xl bg-green-deep text-2xl text-turmeric">
            🎙
          </Link>
        )}
        <div className="min-w-0 flex-1">
          {title ? (
            <h1 className="truncate text-xl font-bold leading-tight text-green-dark">
              <Bi hi={title.hi} en={title.en} />
            </h1>
          ) : (
            <div className="text-xl font-bold leading-tight text-green-dark">
              हिसाब सुनो
              <span className="en">HisaabSuno · voice meeting book</span>
            </div>
          )}
        </div>
      </header>
      {children}
    </div>
  );
}
