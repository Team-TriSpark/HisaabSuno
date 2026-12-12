/** Server components: the database, checked against this browser's group (its demo copy or its real group). Throws ServiceError(404). */
import type { DB } from './db';
import { currentScope } from './sandbox';
import { assertMeetingInGroup, assertMemberInGroup } from './service';

export async function scoped(): Promise<{ db: DB; groupId: number; real: boolean }> {
  return currentScope();
}

export async function dbForMeeting(meetingId: number): Promise<DB> {
  const { db, groupId } = await scoped();
  assertMeetingInGroup(db, meetingId, groupId);
  return db;
}

export async function dbForMember(memberId: number): Promise<DB> {
  const { db, groupId } = await scoped();
  assertMemberInGroup(db, memberId, groupId);
  return db;
}
