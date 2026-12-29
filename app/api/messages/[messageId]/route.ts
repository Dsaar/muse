import { after, NextResponse, type NextRequest } from "next/server";
import { requireWorkspace } from "@/lib/auth";
import { getMessageStatus } from "@/lib/data/studio";
import { getEntitlements } from "@/lib/entitlements";
import { resumeStuck } from "@/lib/jobs/recover";
import { isFinal } from "@/lib/data/types";
import { parseId } from "@/lib/studio/params";

const noStore = { "Cache-Control": "no-store" };

/**
 * The statuses of one message's generations. The studio polls this every 2 s while a
 * message is in flight. After answering, it recovers any of the message's jobs whose
 * runner never came or died (lib/jobs/recover.ts): compare and set steps only, so a
 * job can't start twice or move backwards however often this runs. Any member of the
 * message's workspace may poll it, and so resume it.
 */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/messages/[messageId]">) {
  const { workspaceId } = await requireWorkspace();
  const messageId = parseId((await ctx.params).messageId);
  if (!messageId) return NextResponse.json({ error: "Bad message id." }, { status: 400, headers: noStore });

  const { historyCutoff } = await getEntitlements();
  const status = await getMessageStatus(workspaceId, messageId, historyCutoff);
  if (!status) return NextResponse.json({ error: "Not found." }, { status: 404, headers: noStore });

  if (status.generations.some((g) => !isFinal(g.status))) {
    after(() => resumeStuck(workspaceId, messageId).catch((error) => console.error(`[message ${messageId}] recovery failed`, error)));
  }
  return NextResponse.json(status, { headers: noStore });
}
