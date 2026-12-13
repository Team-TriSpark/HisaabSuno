import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { MeetingScreen } from "@/components/meeting/MeetingScreen";
import { OfflineMeeting } from "@/components/meeting/OfflineMeeting";
import { dbForMeeting } from "@/lib/scope";
import { meetingState, ServiceError } from "@/lib/service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "मीटिंग / Meeting" };

export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // a meeting started with no network: rendered on the phone from its saved copy (OfflineMeeting)
  if (id === "offline") return <OfflineMeeting />;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) notFound();
  let s;
  try {
    s = meetingState(await dbForMeeting(n), n);
  } catch (e) {
    if (e instanceof ServiceError) notFound();
    throw e;
  }
  if (s.meeting.status === "closed") redirect(`/meeting/${n}/summary`);
  return <MeetingScreen meetingId={n} group={s.group} members={s.members} initialEntries={s.entries} />;
}
