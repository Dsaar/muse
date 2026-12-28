/**
 * Dev data: the studio's sample chats, written into the database for one account.
 * Run it once per account; any number of accounts can be seeded side by side.
 *
 *   npx tsx prisma/seed.ts --user <clerkUserId>
 *
 * - Refuses to run when NODE_ENV is production.
 * - Idempotent: ids are derived from the owner and a fixed key, and a chat that
 *   already exists is skipped whole. Running it twice changes nothing.
 * - One transaction per chat, and every rule that spans tables holds: each job
 *   costs 1 and has one charge, each failed job has one refund (in its charge's
 *   period), and Usage.used is charges minus refunds per period.
 * - Images are placeholders: public ids under dev-samples/<owner>/ map to the local
 *   files in public/studio-samples by their last segment (lib/data/images.ts). The
 *   owner is in every unique column (ids, public ids, asset ids), so accounts never collide.
 * - One extra chat belongs to user_dev_other, a made-up id nobody can sign in as,
 *   so a foreign id can be tested for the 404. One more is in that user's made-up team,
 *   org_dev_other, so a foreign team's chat can be tested for the 404 too (plan 09).
 * - Every sample is in a workspace: the owner's Personal (its id is the owner's), unless
 *   it names a team.
 * - Queued and running jobs resolve to failed once the chat is opened (or npm run sweep
 *   runs): recovery fails dev sample jobs without calling Cloudinary (plan 06).
 */
import "dotenv/config";
import { createHash } from "node:crypto";
import { statSync } from "node:fs";
import { join } from "node:path";
import { db } from "./db";

const OTHER_USER_ID = "user_dev_other";
const OTHER_TEAM_ID = "org_dev_other";
const minute = 60 * 1000;
const day = 24 * 60 * minute;

type Status = "queued" | "running" | "succeeded" | "failed";
type File = { name: string; width: number; height: number };

/** The sample files and their pixel sizes (read with sips). */
const files = {
  perfume: { name: "product-perfume.jpg", width: 58, height: 58 },
  sneaker: { name: "product-sneaker.jpg", width: 58, height: 58 },
  headphone: { name: "product-headphone.jpg", width: 58, height: 58 },
  skincare: { name: "product-skincare.jpg", width: 58, height: 58 },
  coffee: { name: "product-coffee.jpg", width: 58, height: 58 },
  perfume1: { name: "perfume-1-full.jpg", width: 417, height: 567 },
  perfume2: { name: "perfume-2.jpg", width: 128, height: 142 },
  perfume3: { name: "perfume-3.jpg", width: 128, height: 142 },
} satisfies Record<string, File>;

type Job = { status: Status; finishedAfterMs?: number; result?: File };
type SampleChat = {
  key: string;
  owner: string;
  /** The team it belongs to; the owner's Personal workspace when absent. */
  workspace?: string;
  title: string;
  product: File;
  agoMs: number;
  prompt: string;
  jobs: Job[];
  /** Slot of the result to pick (1-based). */
  selectedSlot?: number;
};

function sampleChats(userId: string): SampleChat[] {
  return [
    {
      key: "perfume",
      owner: userId,
      title: "Perfume Campaign",
      product: files.perfume,
      agoMs: 26 * minute,
      prompt:
        "Create a luxury perfume campaign for our new fragrance. Luxurious, modern, minimal. Use soft light, flower elements, and an elegant headline.",
      jobs: [files.perfume1, files.perfume2, files.perfume3].map((result, index) => ({
        status: "succeeded",
        finishedAfterMs: minute + index * 10_000,
        result,
      })),
      selectedSlot: 1,
    },
    {
      key: "sneaker",
      owner: userId,
      title: "Sneaker Launch",
      product: files.sneaker,
      agoMs: day,
      prompt: "Bold launch ad for our new running shoe, clean studio light.",
      jobs: [{ status: "running" }, { status: "running" }, { status: "queued" }],
    },
    {
      key: "headphone",
      owner: userId,
      title: "Headphone Ad",
      product: files.headphone,
      agoMs: 2 * day,
      prompt: "Premium headphones on a calm, minimal set.",
      jobs: [{ status: "running" }, { status: "failed", finishedAfterMs: 40_000 }],
    },
    {
      key: "skincare",
      owner: userId,
      title: "Skincare Product",
      product: files.skincare,
      agoMs: 3 * day,
      prompt: "Fresh, soft skincare ad with natural textures.",
      jobs: [{ status: "queued" }, { status: "queued" }],
    },
    {
      key: "coffee",
      owner: userId,
      title: "Coffee Brand",
      product: files.coffee,
      agoMs: 5 * day,
      prompt: "Warm, cosy coffee ad for a morning feel.",
      jobs: [
        { status: "failed", finishedAfterMs: 35_000 },
        { status: "failed", finishedAfterMs: 38_000 },
      ],
    },
    {
      key: "other",
      owner: OTHER_USER_ID,
      title: "Someone else's chat",
      product: files.perfume,
      agoMs: 10 * minute,
      prompt: "Not yours.",
      jobs: [{ status: "running" }, { status: "succeeded", finishedAfterMs: minute, result: files.perfume1 }],
    },
    {
      key: "other-team",
      owner: OTHER_USER_ID,
      workspace: OTHER_TEAM_ID,
      title: "Another team's chat",
      product: files.coffee,
      agoMs: 20 * minute,
      prompt: "Not your team.",
      jobs: [{ status: "succeeded", finishedAfterMs: minute, result: files.perfume2 }],
    },
  ];
}

/** A stable UUID (version 8, RFC 9562 variant) from the owner and a key. */
function seedId(owner: string, key: string): string {
  const hex = createHash("sha256").update(`admuse-dev-seed:${owner}:${key}`).digest("hex");
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** The 1st of the UTC month, as the date Postgres stores. lib/entitlements.ts has the app's copy. */
function periodOf(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

/** Asset.publicId and cloudinaryAssetId are unique across all users, so both carry the owner. */
function assetFields(owner: string, chatKey: string, file: File) {
  const stem = file.name.replace(/\.[a-z]+$/, "");
  return {
    publicId: `dev-samples/${owner}/${chatKey}/${stem}`,
    cloudinaryAssetId: `dev-sample-${owner}-${chatKey.replace("/", "-")}-${stem}`,
    version: 1,
    width: file.width,
    height: file.height,
    format: "jpg" as const,
    bytes: statSync(join(process.cwd(), "public", "studio-samples", file.name)).size,
  };
}

/** Writes one chat in one transaction. Returns false when it already existed. */
async function seedChat(sample: SampleChat, now: Date): Promise<boolean> {
  const owner = sample.owner;
  const workspaceId = sample.workspace ?? owner;
  const id = (key: string) => seedId(owner, `${sample.key}:${key}`);
  const chatId = id("chat");

  return db.transaction(async (tx) => {
    if (await tx.orm.public.Chat.first({ id: chatId })) return false;

    await tx.execute(tx.raw.sql`INSERT INTO "User" ("id") VALUES (${owner}) ON CONFLICT ("id") DO NOTHING`.affectedCount().build());
    const kind = workspaceId === owner ? "personal" : "team";
    await tx.execute(tx.raw.sql`INSERT INTO "Workspace" ("id", "kind") VALUES (${workspaceId}, ${kind}) ON CONFLICT ("id") DO NOTHING`.affectedCount().build());

    const sentAt = new Date(now.getTime() - sample.agoMs);
    const finishTimes = sample.jobs.map((job) =>
      job.finishedAfterMs === undefined ? null : new Date(sentAt.getTime() + job.finishedAfterMs),
    );
    const lastActivityAt = new Date(Math.max(sentAt.getTime(), ...finishTimes.map((t) => t?.getTime() ?? 0)));

    await tx.orm.public.Chat.create({ id: chatId, workspaceId, userId: owner, title: sample.title, createdAt: sentAt, lastActivityAt });

    const uploadId = id("upload");
    await tx.orm.public.Asset.create({
      id: uploadId,
      workspaceId,
      userId: owner,
      chatId,
      kind: "upload",
      ...assetFields(owner, sample.key, sample.product),
      originalFilename: sample.product.name,
      createdAt: sentAt,
    });

    const messageId = id("message");
    await tx.orm.public.Message.create({
      id: messageId,
      workspaceId,
      userId: owner,
      chatId,
      kind: "generate",
      prompt: sample.prompt,
      sourceAssetId: uploadId,
      variationCount: sample.jobs.length,
      idempotencyKey: `dev-seed:${sample.key}`,
      createdAt: sentAt,
    });

    const period = periodOf(sentAt);
    let used = 0;
    const resultIds: string[] = [];

    for (const [index, job] of sample.jobs.entries()) {
      const slot = index + 1;
      const generationId = id(`generation:${slot}`);
      const finishedAt = finishTimes[index];
      await tx.orm.public.Generation.create({
        id: generationId,
        workspaceId,
        userId: owner,
        messageId,
        slot,
        status: job.status,
        cost: 1,
        idempotencyKey: `${messageId}:${slot}`,
        errorCode: job.status === "failed" ? "timeout" : null,
        errorMessage: job.status === "failed" ? "Sample: the provider didn't answer in time." : null,
        createdAt: sentAt,
        startedAt: job.status === "queued" ? null : new Date(sentAt.getTime() + 2_000),
        finishedAt,
      });

      await tx.orm.public.CreditEntry.create({
        id: id(`charge:${slot}`),
        workspaceId,
        userId: owner,
        periodStart: period,
        reason: "charge",
        delta: 1,
        generationId,
        createdAt: sentAt,
      });
      used += 1;

      if (job.status === "failed") {
        await tx.orm.public.CreditEntry.create({
          id: id(`refund:${slot}`),
          workspaceId,
          userId: owner,
          periodStart: period,
          reason: "refund",
          delta: -1,
          generationId,
          createdAt: finishedAt ?? sentAt,
        });
        used -= 1;
      }

      if (job.status === "succeeded" && job.result) {
        const resultId = id(`result:${slot}`);
        await tx.orm.public.Asset.create({
          id: resultId,
          workspaceId,
          userId: owner,
          chatId,
          kind: "generated",
          generationId,
          parentId: uploadId,
          ...assetFields(owner, `${sample.key}/${slot}`, job.result),
          createdAt: finishedAt ?? sentAt,
        });
        resultIds[slot] = resultId;
      }
    }

    const selectedAssetId = sample.selectedSlot ? resultIds[sample.selectedSlot] : undefined;
    if (selectedAssetId) {
      await tx.orm.public.Chat.where({ id: chatId, workspaceId }).updateFirst({ selectedAssetId });
    }

    if (used !== 0) {
      await tx.execute(
        tx.raw.sql`
          INSERT INTO "Usage" ("workspaceId", "periodStart", "used") VALUES (${workspaceId}, ${period}::date, ${used})
          ON CONFLICT ("workspaceId", "periodStart") DO UPDATE SET "used" = "Usage"."used" + excluded."used"
        `
          .affectedCount()
          .build(),
      );
    }
    return true;
  });
}

function userArg(): string {
  const index = process.argv.indexOf("--user");
  const value = index === -1 ? undefined : process.argv[index + 1];
  if (!value || !/^user_[A-Za-z0-9]+$/.test(value)) {
    throw new Error("Pass the Clerk user id to seed for: npx tsx prisma/seed.ts --user user_...");
  }
  return value;
}

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("The seed writes dev data and never runs in production.");
  const userId = userArg();
  const now = new Date();

  for (const sample of sampleChats(userId)) {
    const created = await seedChat(sample, now);
    console.log(`${created ? "created" : "skipped (exists)"}  ${sample.workspace ?? sample.owner}  ${sample.title}`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.close());
