import type { Metadata } from "next";
import { GroupScreen } from "@/components/screens/GroupScreen";
import { Shell } from "@/components/Shell";
import { DEMO_GROUP } from "@/lib/demo";
import { scoped } from "@/lib/scope";
import { homeOverview } from "@/lib/service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "समूह / Group" };

export default async function GroupPage() {
  const { db, groupId } = await scoped();
  const h = homeOverview(db, groupId);
  return (
    <Shell wide title={{ hi: h.group.name, en: h.group.name }} back="/">
      <GroupScreen members={h.members} demo={h.group.name === DEMO_GROUP.name} />
    </Shell>
  );
}
