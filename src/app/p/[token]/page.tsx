import type { Metadata } from "next";
import { LangSwitch } from "@/components/LangSwitch";
import { LogoMark } from "@/components/Icons";
import { PublicPassbook } from "@/components/screens/PublicPassbook";
import { Bi } from "@/components/Bi";

export const metadata: Metadata = { title: "पासबुक / Passbook", robots: { index: false, follow: false } };

/** Public, read-only passbook behind a WhatsApp share link. No navigation into the app: nothing to change here. */
export default async function SharedPassbookPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <div className="page page--wide">
      <header className="mtg-bar page-bar">
        <span className="mark" aria-hidden>
          <LogoMark size={48} />
        </span>
        <div className="font-display text-xl font-bold leading-tight text-green-dark">
          <Bi hi="हिसाब सुनो: पासबुक" en="HisaabSuno: passbook" />
        </div>
        <LangSwitch />
      </header>
      <PublicPassbook token={token} />
    </div>
  );
}
