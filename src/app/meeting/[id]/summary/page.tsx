import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { SummaryScreen } from "@/components/summary/SummaryScreen";
import { dbForMeeting } from "@/lib/scope";
import { ServiceError, summary } from "@/lib/service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "मीटिंग का हिसाब / Meeting summary" };

export default async function SummaryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) notFound();
  let s;
  try {
    s = summary(await dbForMeeting(n), n);
  } catch (e) {
    if (e instanceof ServiceError) notFound();
    throw e;
  }
  return (
    <Shell wide title={{ hi: "मीटिंग का हिसाब", en: "Meeting summary" }} back={s.meeting.status === "open" ? `/meeting/${n}` : "/"}>
      <SummaryScreen initial={s} />
    </Shell>
  );
}
