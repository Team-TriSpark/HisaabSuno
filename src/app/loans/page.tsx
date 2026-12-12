import type { Metadata } from "next";
import { LoansScreen } from "@/components/screens/LoansScreen";
import { Shell } from "@/components/Shell";
import { scoped } from "@/lib/scope";
import { homeOverview } from "@/lib/service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "लोन / Loans" };

export default async function LoansPage() {
  const { db, groupId } = await scoped();
  const h = homeOverview(db, groupId);
  return (
    <Shell wide title={{ hi: "लोन", en: "Loans" }} back="/">
      <LoansScreen openMeetingId={h.openMeeting?.id ?? null} />
    </Shell>
  );
}
