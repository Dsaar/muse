import { NextResponse, type NextRequest } from "next/server";
import { requireUserId } from "@/lib/auth";
import { getMessageStatus } from "@/lib/data/studio";
import { parseId } from "@/lib/studio/params";

const noStore = { "Cache-Control": "no-store" };

/** The statuses of one message's generations. The studio polls this every 2 s while a message is in flight. */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/messages/[messageId]">) {
  const userId = await requireUserId();
  const messageId = parseId((await ctx.params).messageId);
  if (!messageId) return NextResponse.json({ error: "Bad message id." }, { status: 400, headers: noStore });

  const status = await getMessageStatus(userId, messageId);
  if (!status) return NextResponse.json({ error: "Not found." }, { status: 404, headers: noStore });

  return NextResponse.json(status, { headers: noStore });
}
