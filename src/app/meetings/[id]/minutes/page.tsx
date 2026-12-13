import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MinutesScreen } from "@/components/screens/MinutesScreen";
import { Shell } from "@/components/Shell";
import { dbForMeeting } from "@/lib/scope";
import { meetingState, ServiceError } from "@/lib/service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "कार्यवाही / Minutes" };

export default async function MinutesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) notFound();
  let s;
  try {
    s = meetingState(await dbForMeeting(n), n);
  } catch (e) {
    if (e instanceof ServiceError) notFound();
    throw e;
  }
  const [y, m, d] = s.meeting.date.split("-");
  return (
    <Shell doc title={{ hi: "बैठक की कार्यवाही", en: "Meeting minutes" }} back="/meetings">
      <MinutesScreen meetingId={n} groupName={s.group.name} date={`${d}/${m}/${y}`} />
    </Shell>
  );
}
