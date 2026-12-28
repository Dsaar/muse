import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspace } from "@/lib/auth";
import { getDownloadUrl } from "@/lib/data/studio";
import { parseFormat, parseId } from "@/lib/studio/params";

const noStore = { "Cache-Control": "no-store" };

/** Sends the browser to a download of one asset in one format. The URL is made at click time, so links never go stale. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/assets/[assetId]/download">) {
  const { workspaceId } = await requireWorkspace();
  const assetId = parseId((await ctx.params).assetId);
  const format = parseFormat(request.nextUrl.searchParams.get("format"));
  if (!assetId || !format) return NextResponse.json({ error: "Bad asset id or format." }, { status: 400, headers: noStore });

  const url = await getDownloadUrl(workspaceId, assetId, format);
  if (!url) return NextResponse.json({ error: "Not found." }, { status: 404, headers: noStore });

  return NextResponse.redirect(new URL(url, request.url), { status: 307, headers: noStore });
}
