import { handleWithCookie, readBody } from '@/lib/api';
import { createGroup } from '@/lib/groups';

export const dynamic = 'force-dynamic';

/**
 * Create a real group. Body: { name, weeklySaving, pin (4 digits), members: [{nameHi, nameEn?, lang?, savings?, loanLeft?}],
 * village?, interestPctMonth?, loanWeeks? }. Returns { groupId, code } and switches this browser to the new group.
 */
export async function POST(req: Request) {
  const body = await readBody(req);
  return handleWithCookie(
    req,
    (db) => {
      const { groupId, code, token } = createGroup(db, {
        name: body.name, weeklySaving: body.weeklySaving, pin: body.pin, village: body.village,
        members: body.members, interestPctMonth: body.interestPctMonth, loanWeeks: body.loanWeeks,
        checkerPin: body.checkerPin, checkerRole: body.checkerRole,
      });
      return { body: { groupId, code }, token };
    },
    201,
  );
}
