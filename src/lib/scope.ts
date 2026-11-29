/** Server components: the database, checked against this browser's demo group. Throws ServiceError(404). */
import { getDb, type DB } from './db';
import { currentGroupId } from './sandbox';
import { assertMeetingInGroup, assertMemberInGroup } from './service';

export async function scoped(): Promise<{ db: DB; groupId: number }> {
  const db = getDb();
  return { db, groupId: await currentGroupId(db) };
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
