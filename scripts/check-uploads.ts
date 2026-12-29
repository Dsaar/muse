/*
 * npm run check:uploads
 *
 * Proves on the real Cloudinary account, through our own signing code, that product
 * photos are private and stay with their owner (plan 05). Each check prints ✅ or ❌,
 * and any ❌ exits 1. A setting is only a claim until this passes (AGENTS.md).
 *
 * It uses two made-up users, user_check_a and user_check_b, uploads a few tiny images,
 * and deletes everything it made, in Cloudinary and in the database, even when a check
 * fails. It also removes what a crashed earlier run left behind. Costs: 3 tiny uploads,
 * about 20 delivery requests and about 8 Admin API calls. No generations.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { cloudinaryConfig } from "../lib/cloudinary/config";
import { adminGet, unixSeconds, uploadApiPost } from "../lib/cloudinary/http";
import { destroyImage, findUpload, signUpload, uploadFolder, type VerifiedUpload } from "../lib/cloudinary/uploads";
import { createChatWithUpload } from "../lib/data/chats";
import { assetImages } from "../lib/data/images";
import { db } from "../prisma/db";

const USER_A = "user_check_a";
const USER_B = "user_check_b";
/** A Personal workspace: the user acts in their own id (plan 09). */
/** Checks run with room to spare: credits are proven by npm run check:credits (plan 12). */
const roomy = { limit: 1000, historyCutoff: null };
/** The chat a createChatWithUpload call made (or found), or a thrown error. */
function created<T extends { kind: string }>(result: T): Extract<T, { kind: "created" }> {
  if (result.kind !== "created") throw new Error(`expected a chat, got ${result.kind}`);
  return result as Extract<T, { kind: "created" }>;
}
const personal = (userId: string) => ({ userId, workspaceId: userId, allowance: roomy });
const PUBLIC_FOLDER = "checks";

// Tiny images: a 1×1 PNG, a different 1×1 PNG, and a 1×1 GIF (a format we refuse).
const png = (b64: string) => new Blob([Buffer.from(b64, "base64")], { type: "image/png" });
const PNG_1 = png("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==");
const PNG_2 = png("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==");
const GIF = new Blob([Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64")], { type: "image/gif" });

// Real browsers' Accept headers. Both list image/jxl, which once broke signed f_auto URLs.
const ACCEPT = {
  chrome: "image/jxl,image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
  safari: "image/webp,image/avif,image/jxl,image/heic,image/heic-sequence,video/*;q=0.8,image/png,image/svg+xml,image/*;q=0.8,*/*;q=0.5",
  plain: "*/*",
};

let failures = 0;
function report(ok: boolean, name: string, detail: string) {
  if (!ok) failures++;
  console.log(`${ok ? "✅" : "❌"} ${name}\n     ${detail}`);
}

type Answer = { status: number; body: { error?: { message?: string }; [key: string]: unknown } };

/** A raw Upload API POST with exactly these fields: nothing signed or added for us. */
async function rawUpload(fields: Record<string, string>, file: Blob, type = "image"): Promise<Answer> {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  form.append("file", file, "check");
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudinaryConfig().cloudName}/${type}/upload`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(15_000),
  });
  return { status: response.status, body: (await response.json().catch(() => ({}))) as Answer["body"] };
}

function refusal(answer: Answer) {
  return `HTTP ${answer.status}: ${answer.body.error?.message ?? JSON.stringify(answer.body).slice(0, 120)}`;
}

async function get(url: string, accept = ACCEPT.plain) {
  const response = await fetch(url, { headers: { accept }, signal: AbortSignal.timeout(15_000) });
  await response.arrayBuffer();
  return { status: response.status, type: response.headers.get("content-type") ?? "", error: response.headers.get("x-cld-error") ?? "" };
}

/** Everything in our check folders, so a crashed run's leftovers go too. */
async function leftovers(): Promise<Array<{ publicId: string; type: "authenticated" | "upload" }>> {
  const found: Array<{ publicId: string; type: "authenticated" | "upload" }> = [];
  for (const folder of [uploadFolder(USER_A), uploadFolder(USER_B), PUBLIC_FOLDER]) {
    const answer = await adminGet(`/resources/by_asset_folder?asset_folder=${encodeURIComponent(folder)}&max_results=100`);
    const resources = (answer.body as { resources?: Array<{ public_id: string; type: string }> } | null)?.resources ?? [];
    for (const r of resources) if (r.type === "authenticated" || r.type === "upload") found.push({ publicId: r.public_id, type: r.type });
  }
  return found;
}

async function cleanUp() {
  const files = await leftovers();
  const results = await Promise.all(files.map((f) => destroyImage(f.publicId, f.type)));
  // Deleting their Personal workspaces cascades to the chats and the chats' assets; then the User rows.
  await db.orm.public.Workspace.where((w) => w.id.in([USER_A, USER_B])).deleteAndCount();
  const users = await db.orm.public.User.where((u) => u.id.in([USER_A, USER_B])).deleteAndCount();
  return `${files.length} file(s) deleted (${results.join(", ") || "none"}), ${users} user row(s) deleted`;
}

async function main() {
  const { cloudName } = cloudinaryConfig();
  console.log(`Cloud ${cloudName}. Cleaning up any earlier run: ${await cleanUp()}\n`);

  let upload: VerifiedUpload | null = null;
  try {
    // 1. Our signed upload lands where we said, as authenticated.
    const ticket = signUpload(USER_A);
    const first = await rawUpload(ticket.fields, PNG_1);
    const expectedId = `${uploadFolder(USER_A)}/${ticket.uploadId}`;
    report(
      first.status === 200 && first.body.type === "authenticated" && first.body.public_id === expectedId && first.body.asset_folder === uploadFolder(USER_A),
      "1. Our signed upload is stored as authenticated in the user's folder",
      `HTTP ${first.status}, type ${String(first.body.type)}, ${String(first.body.public_id)}, folder ${String(first.body.asset_folder)}`,
    );

    // 2. No signature and no preset.
    const unsigned = await rawUpload({ public_id: `${uploadFolder(USER_A)}/${randomUUID()}`, type: "authenticated" }, PNG_1);
    report(unsigned.status >= 400 && unsigned.status < 500, "2. An upload with no signature is refused", refusal(unsigned));

    // 3. Unsigned, naming the account's signed preset.
    const preset = await rawUpload({ upload_preset: "ml_default" }, PNG_1);
    report(preset.status >= 400 && preset.status < 500, "3. An unsigned upload naming the signed preset is refused", refusal(preset));

    // 4. A's signed fields, pointed at B's folder.
    const toB = await rawUpload({ ...signUpload(USER_A).fields, public_id: `${uploadFolder(USER_B)}/${randomUUID()}` }, PNG_1);
    report(toB.status === 401 || toB.status === 400, "4. User A's signature can't upload into user B's folder", refusal(toB));

    // 5. A's signed fields, made public.
    const madePublic = await rawUpload({ ...signUpload(USER_A).fields, type: "upload" }, PNG_1);
    report(madePublic.status === 401 || madePublic.status === 400, "5. Changing the signed type to public is refused", refusal(madePublic));

    // 6. Replaying A's exact fields with another file doesn't replace the photo.
    const before = await findUpload(USER_A, ticket.uploadId);
    const replay = await rawUpload(ticket.fields, PNG_2);
    const after = await findUpload(USER_A, ticket.uploadId);
    const unchanged =
      before.found && after.found && before.upload.version === after.upload.version && before.upload.cloudinaryAssetId === after.upload.cloudinaryAssetId;
    report(
      unchanged && (replay.status !== 200 || replay.body.existing === true),
      "6. A replayed signature can't replace the photo (overwrite=false)",
      `HTTP ${replay.status}, existing ${String(replay.body.existing)}, version ${before.found ? before.upload.version : "?"} → ${after.found ? after.upload.version : "?"}`,
    );

    // 7. A GIF with a valid signature.
    const gif = await rawUpload(signUpload(USER_A).fields, GIF);
    report(gif.status === 400, "7. A GIF is refused by the signed allowed_formats", refusal(gif));

    if (!after.found) throw new Error("The photo from check 1 isn't there, so the delivery checks can't run.");
    upload = after.upload;

    // 8. Our signed URLs work, for every real browser's Accept header.
    const { full, thumb } = assetImages(upload, "check");
    const delivered = [];
    for (const [name, accept] of Object.entries(ACCEPT)) {
      for (const [size, url] of [["full", full.src], ["thumb", thumb.src]]) delivered.push({ name: `${size}/${name}`, ...(await get(url, accept)) });
    }
    report(
      delivered.every((d) => d.status === 200 && d.type.startsWith("image/")),
      "8. Our signed full and thumb URLs deliver, including to browsers that accept JPEG XL",
      delivered.map((d) => `${d.name} ${d.status} ${d.type}${d.error ? ` (${d.error})` : ""}`).join(", "),
    );

    // 9. The same image without a signature.
    const base = `https://res.cloudinary.com/${cloudName}/image/authenticated`;
    const tail = `v${upload.version}/${upload.publicId}.${upload.format}`;
    const bareOriginal = await get(`${base}/${tail}`);
    const bareResized = await get(`${base}/c_fill,h_400,w_400/${tail}`);
    report(
      bareOriginal.status === 401 && bareResized.status === 401,
      "9. Without a signature the photo and its transformations are refused",
      `original ${bareOriginal.status} (${bareOriginal.error}), transformed ${bareResized.status} (${bareResized.error})`,
    );

    // 10. A signed URL with its transformation changed.
    const altered = await get(thumb.src.replace("w_400", "w_401"));
    report(altered.status === 401, "10. A signed URL with a changed transformation is refused", `${altered.status} (${altered.error})`);

    // 11. Strict transformations, on a public image of our own.
    const publicId = `${PUBLIC_FOLDER}/strict-${randomUUID()}`;
    const publicUpload = await uploadApiPost("/image/upload", { asset_folder: PUBLIC_FOLDER, public_id: publicId, timestamp: unixSeconds(), type: "upload" }, PNG_1, "check.png");
    const publicVersion = (publicUpload.body as { version?: number } | null)?.version;
    const original = await get(`https://res.cloudinary.com/${cloudName}/image/upload/v${publicVersion}/${publicId}.png`);
    const strict = await get(`https://res.cloudinary.com/${cloudName}/image/upload/w_37/v${publicVersion}/${publicId}.png`);
    report(
      publicUpload.status === 200 && original.status === 200 && strict.status === 401,
      "11. Strict transformations: an unsigned transformation of a public image is refused",
      `public original ${original.status}, unsigned w_37 ${strict.status}${strict.error ? ` (${strict.error})` : ""}${strict.status === 200 ? ". Turn on Strict transformations in Console → Settings → Security." : ""}`,
    );

    // 12. Restricted fetch.
    const fetched = await get(`https://res.cloudinary.com/${cloudName}/image/fetch/w_37/https://res.cloudinary.com/demo/image/upload/sample.jpg`);
    report(fetched.status === 401, "12. An unsigned fetch of a remote image is refused", `${fetched.status} (${fetched.error})`);

    // 13. Another user's id points at nothing, because the path comes from the caller.
    const asB = await findUpload(USER_B, ticket.uploadId);
    const random = await findUpload(USER_A, randomUUID());
    const own = await findUpload(USER_A, ticket.uploadId);
    report(
      !asB.found && asB.reason === "not_found" && !random.found && own.found,
      "13. User B can't claim user A's upload, and a made-up id isn't found",
      `as B: ${asB.found ? "FOUND" : asB.reason}, random: ${random.found ? "FOUND" : random.reason}, as A: ${own.found ? "found" : own.reason}`,
    );

    // 14. Two Generate presses at once give one chat, with one first message. The jobs it
    // queues are never run here, so nothing is generated.
    const input = { upload, title: "Check race", originalFilename: "check.png", prompt: "Check race", idempotencyKey: randomUUID() };
    const [made, again] = await Promise.all([createChatWithUpload(personal(USER_A), input), createChatWithUpload(personal(USER_A), input)]);
    const one = created(made);
    const two = created(again);
    const chats = await db.orm.public.Chat.where({ userId: USER_A }).all();
    const assets = await db.orm.public.Asset.where({ publicId: upload.publicId }).all();
    const messages = await db.orm.public.Message.where({ userId: USER_A }).all();
    report(
      one.chatId === two.chatId && chats.length === 1 && assets.length === 1 && assets[0]?.userId === USER_A && messages.length === 1,
      "14. Two concurrent Generates for one photo make one chat",
      `chat ids ${one.chatId === two.chatId ? "equal" : "DIFFERENT"}, ${chats.length} chat row(s), ${assets.length} asset row(s), ${messages.length} message(s)`,
    );
  } finally {
    console.log(`\nCleaning up: ${await cleanUp()}`);
    const remaining = await leftovers();
    report(remaining.length === 0, "Nothing left behind in Cloudinary", `${remaining.length} file(s) left`);
    await db.close();
  }

  console.log(failures ? `\n✗ ${failures} check(s) failed.` : "\n✓ Every check passed.");
  process.exitCode = failures ? 1 : 0;
}

main().catch(async (error) => {
  console.error(error);
  process.exitCode = 1;
});
