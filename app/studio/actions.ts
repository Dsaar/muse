"use server";

/*
 * The studio's server actions. Each is a public endpoint: it starts with
 * requireWorkspace() (or requireUserId() for the uploader's own photo), then validates
 * its input, then scopes by the session's workspace (npm run check:auth proves the first
 * line). Chats land in the workspace open in the session (plan 09).
 *
 * Every paid action then reads the open workspace's plan from the same session
 * (getEntitlements, plan 12) and hands its limit to the queue, which charges in the
 * transaction that queues the jobs. A team without a plan is refused before any query.
 */
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { requireUserId, requireWorkspace, type Session } from "@/lib/auth";
import { CloudinaryUnavailableError } from "@/lib/cloudinary/http";
import { findUpload, signUpload, uploadPublicId, type UploadTicket } from "@/lib/cloudinary/uploads";
import { chatTitle, createChatWithUpload } from "@/lib/data/chats";
import { isAccountClosing, purgeChat, softDeleteChat } from "@/lib/data/deletion";
import { setHeadline } from "@/lib/data/headlines";
import { AccountClosingError } from "@/lib/data/identity";
import { readyFacts, startRead } from "@/lib/data/product-reads";
import { cleanHeadline } from "@/lib/actions/presentation";
import { getEntitlements, nextPeriodStart, type Entitlements } from "@/lib/entitlements";
import { queueEdit, queueFill, queuePrompt, queueRetry, type Payer } from "@/lib/jobs/queue";
import { DEFAULT_VARIATIONS } from "@/lib/plans";
import { noCreditsMessage, noPlanMessage, tooManyVariationsMessage, tooOldMessage } from "@/lib/studio/credits-copy";
import { runRead } from "@/lib/jobs/read";
import { runJob, runJobs } from "@/lib/jobs/run";
import { editKinds, editRules, hasWords, PROMPT_MAX_LENGTH } from "@/lib/studio/rules";

/**
 * Signed fields for posting one product photo straight to Cloudinary, into the caller's
 * folder (uploads/<userId>/<uploadId>). The server picks the place; the browser can't
 * change it without breaking the signature. Takes no input.
 */
export async function startUpload(): Promise<UploadTicket> {
  const userId = await requireUserId();
  // Once an account deletion has listed the folder, nothing new may land in it (plan 13).
  if (await isAccountClosing(userId)) throw new AccountClosingError();
  return signUpload(userId);
}

/** Up to 500 characters, trimmed. Empty means "art direct it for me" and is stored as null (plan 07). */
const promptSchema = z
  .string()
  .nullable()
  .transform((prompt) => prompt?.trim() || null)
  .refine((prompt) => prompt === null || prompt.length <= PROMPT_MAX_LENGTH);
/** One per press, made by the browser, so a repeat of the same press does nothing new (invariant 3). */
const idempotencyKeySchema = z.uuid();
/** 2 to 4 variations; the plan's maxVariations is checked after (plan 12). */
const variationsSchema = z.int().min(2).max(4).default(DEFAULT_VARIATIONS);

/** The session plus what its open workspace's plan allows: who pays, and how much is there. */
async function payerFor(session: Session): Promise<{ payer: Payer; entitlements: Entitlements }> {
  const entitlements = await getEntitlements();
  return { entitlements, payer: { ...session, allowance: { limit: entitlements.monthlyGenerations, historyCutoff: entitlements.historyCutoff } } };
}

/** Why a paid press can't go ahead before any query, or null when it may: a team without a plan, or too many variations. */
function planRefusal(entitlements: Entitlements, variations = 1): string | null {
  if (entitlements.plan === "none") return noPlanMessage(entitlements.canBuy === "team");
  if (variations > entitlements.maxVariations) return tooManyVariationsMessage(entitlements.maxVariations);
  return null;
}

/** What a press answers once its person asked to delete their account (plan 13). */
const closingMessage = "This account is being deleted.";

/** Runs a write, turning the closing account guard (ensureActor) into a refusal. */
async function unlessClosing<T>(write: () => Promise<T>): Promise<T | "closing"> {
  try {
    return await write();
  } catch (error) {
    if (error instanceof AccountClosingError) return "closing";
    throw error;
  }
}

/** The words for a refusal the queue gave: not enough left, or a chat past the plan's history. */
function queueRefusal(result: { kind: "no_credits"; left: number } | { kind: "too_old" }, entitlements: Entitlements): string {
  return result.kind === "too_old" ? tooOldMessage : noCreditsMessage(result.left, nextPeriodStart(new Date()), entitlements.canBuy);
}

const createChatInput = z.object({
  uploadId: z.uuid(),
  prompt: promptSchema,
  variations: variationsSchema,
  idempotencyKey: idempotencyKeySchema,
  // Only a label to tell products apart; the pixels' facts come from Cloudinary.
  filename: z
    .string()
    .transform((name) => name.trim().slice(0, 255))
    .nullable(),
});

const readProductInput = z.object({ uploadId: z.uuid() });

/**
 * Right after a photo finishes uploading: one AI Vision read of it (plan 07). Saves a
 * "reading" row and runs the read after the response, so it returns at once and never
 * holds up Generate behind it. The path comes from the session, so another user's
 * uploadId points at nothing of theirs. One read per photo: a repeat does nothing.
 */
export async function readProduct(input: unknown): Promise<{ ok: boolean }> {
  const userId = await requireUserId();
  const parsed = readProductInput.safeParse(input);
  if (!parsed.success) return { ok: false };

  if (await isAccountClosing(userId)) return { ok: false };

  const publicId = uploadPublicId(userId, parsed.data.uploadId);
  const readId = await startRead(userId, publicId);
  if (readId) after(() => runRead(userId, readId, publicId));
  return { ok: true };
}

/** Why Generate didn't open a chat. startOver means the photo must be uploaded again. */
export type CreateChatProblem = { error: string; startOver: boolean };

/**
 * Generate in a new chat: check with Cloudinary that the uploaded photo is really this
 * user's image, then save the chat in the open workspace with the photo and the first
 * prompt's queued jobs in one transaction, charged in that same transaction (plan 12),
 * and open the chat. The jobs run after the response (plan 06). A prompt that doesn't fit
 * the pool makes no chat, and the photo stays uploaded for another try.
 */
export async function createChat(input: unknown): Promise<CreateChatProblem> {
  const session = await requireWorkspace();
  const { userId, workspaceId } = session;
  const parsed = createChatInput.safeParse(input);
  if (!parsed.success) return { error: "Add a photo, and keep the prompt under 500 characters.", startOver: false };
  const { uploadId, prompt, filename, variations, idempotencyKey } = parsed.data;
  const { payer, entitlements } = await payerFor(session);
  const refused = planRefusal(entitlements, variations);
  if (refused) return { error: refused, startOver: false };

  // The path is rebuilt from the session, so someone else's uploadId points at nothing.
  let found;
  try {
    found = await findUpload(userId, uploadId);
  } catch (error) {
    if (!(error instanceof CloudinaryUnavailableError)) console.error("createChat: Cloudinary check failed", error);
    return { error: "Couldn't check your photo. Try again.", startOver: false };
  }
  if (!found.found) {
    return found.reason === "not_found"
      ? { error: "Couldn't find that photo. Upload it again.", startOver: true }
      : { error: "That photo can't be used. Upload a JPG, PNG or WebP up to 10 MB.", startOver: true };
  }

  const created = await unlessClosing(async () => createChatWithUpload(payer, {
    upload: found.upload,
    // An empty prompt takes its title from the product read, if it's ready.
    title: chatTitle(prompt, prompt ? null : await readyFacts(userId, found.upload.publicId)),
    originalFilename: filename || null,
    prompt,
    variations,
    idempotencyKey,
  }));
  if (created === "closing") return { error: closingMessage, startOver: false };
  // The same photo already opened a chat in the workspace this user just left.
  if (created.kind === "elsewhere") return { error: "That photo is already in a chat in another workspace. Upload it again.", startOver: true };
  if (created.kind === "no_credits") return { error: queueRefusal(created, entitlements), startOver: false };
  const { chatId, generationIds } = created;
  // After the response, and after the commit above (invariant 5). A repeat press queues nothing.
  if (generationIds.length > 0) after(() => runJobs(workspaceId, generationIds));

  // Refresh first, so the sidebar and the usage pill read again (AGENTS.md gotcha).
  refresh();
  redirect(`/studio/${chatId}`);
}

/** What a chat action tells the composer. */
export type ChatActionResult = { ok: true } | { ok: false; error: string };

const sendPromptInput = z.object({ chatId: z.uuid(), prompt: promptSchema, variations: variationsSchema, idempotencyKey: idempotencyKeySchema });

/**
 * Generate in a chat of the open workspace: 2 to 4 variations from the chat's product photo.
 * The prompt may be empty: every variation is art directed either way (plan 07).
 * One prompt at a time per chat, whoever in the team sends it; a repeat of the same
 * press returns without new jobs.
 */
export async function sendPrompt(input: unknown): Promise<ChatActionResult> {
  const session = await requireWorkspace();
  const parsed = sendPromptInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Keep the prompt under 500 characters." };
  const { payer, entitlements } = await payerFor(session);
  const refused = planRefusal(entitlements, parsed.data.variations);
  if (refused) return { ok: false, error: refused };

  const result = await unlessClosing(() => queuePrompt(payer, parsed.data));
  if (result === "closing") return { ok: false, error: closingMessage };
  if (result.kind === "not_found") return { ok: false, error: "This chat isn't available anymore." };
  if (result.kind === "busy") return { ok: false, error: "Wait for these variations to finish." };
  if (result.kind === "no_credits" || result.kind === "too_old") return { ok: false, error: queueRefusal(result, entitlements) };
  if (result.kind === "queued") after(() => runJobs(session.workspaceId, result.generationIds));

  refresh();
  return { ok: true };
}

const sendEditInput = z
  .object({
    chatId: z.uuid(),
    kind: z.enum(editKinds),
    sourceAssetId: z.uuid(),
    prompt: z
      .string()
      .nullable()
      .transform((prompt) => prompt?.trim() || null),
    idempotencyKey: idempotencyKeySchema,
  })
  .superRefine(({ kind, prompt }, ctx) => {
    const rule = editRules[kind];
    if (rule.required && !prompt) {
      ctx.addIssue({ code: "custom", message: kind === "remove" ? "Say what to remove." : "Describe the change you want." });
    } else if (prompt && prompt.length > rule.maxLength) {
      ctx.addIssue({ code: "custom", message: `Keep it under ${rule.maxLength} characters.` });
    } else if (prompt && kind !== "edit" && !hasWords(prompt)) {
      // Background and Remove put the words in a URL transformation, so they need a letter or digit.
      ctx.addIssue({ code: "custom", message: "Describe it in words." });
    }
  });

/**
 * Edit, Background or Remove on one version of an ad (plan 08): one new image from it,
 * saved as a new version whose parent is that version. The version must be one of the
 * workspace's results in this chat. One job at a time per chat; a repeat of the same press
 * returns without a new job.
 */
export async function sendEdit(input: unknown): Promise<ChatActionResult> {
  const session = await requireWorkspace();
  const parsed = sendEditInput.safeParse(input);
  if (!parsed.success) {
    const custom = parsed.error.issues.find((issue) => issue.code === "custom");
    return { ok: false, error: custom?.message ?? "Couldn't apply that edit." };
  }
  const { payer, entitlements } = await payerFor(session);
  const refused = planRefusal(entitlements);
  if (refused) return { ok: false, error: refused };

  const result = await unlessClosing(() => queueEdit(payer, parsed.data));
  if (result === "closing") return { ok: false, error: closingMessage };
  if (result.kind === "not_found") return { ok: false, error: "That version isn't available anymore." };
  if (result.kind === "busy") return { ok: false, error: "Wait for the current images to finish." };
  if (result.kind === "no_credits" || result.kind === "too_old") return { ok: false, error: queueRefusal(result, entitlements) };
  if (result.kind === "queued") after(() => runJobs(session.workspaceId, result.generationIds));

  refresh();
  return { ok: true };
}

const makeFillInput = z.object({ chatId: z.uuid(), sourceAssetId: z.uuid(), idempotencyKey: idempotencyKeySchema });

/**
 * Make 16:9 on one version (plan 10): a generative fill, run once per image and saved, so
 * every later 16:9 view and download reuses it. Pressing again, from anyone in the
 * workspace, starts nothing. One job at a time per chat.
 */
export async function makeFill(input: unknown): Promise<ChatActionResult> {
  const session = await requireWorkspace();
  const parsed = makeFillInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Couldn't make the 16:9 version." };
  const { payer, entitlements } = await payerFor(session);
  const refused = planRefusal(entitlements);
  if (refused) return { ok: false, error: refused };

  const result = await unlessClosing(() => queueFill(payer, parsed.data));
  if (result === "closing") return { ok: false, error: closingMessage };
  if (result.kind === "not_found") return { ok: false, error: "That version isn't available anymore." };
  if (result.kind === "busy") return { ok: false, error: "Wait for the current images to finish." };
  if (result.kind === "no_credits" || result.kind === "too_old") return { ok: false, error: queueRefusal(result, entitlements) };
  if (result.kind === "queued") after(() => runJobs(session.workspaceId, result.generationIds));

  refresh();
  return { ok: true };
}

const headlineInput = z
  .object({ assetId: z.uuid(), headline: z.string().max(1000).nullable() })
  .transform(({ assetId, headline }) => ({ assetId, cleaned: cleanHeadline(headline) }));

/**
 * Sets or clears the headline on one ad (plan 10). It's drawn by a signed overlay in every
 * format and download, so no new image is made. Empty clears it. One per image, shared by
 * the workspace.
 */
export async function saveHeadline(input: unknown): Promise<ChatActionResult> {
  const { workspaceId } = await requireWorkspace();
  const parsed = headlineInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Couldn't save that headline." };
  const { assetId, cleaned } = parsed.data;
  if (!cleaned.ok) return { ok: false, error: cleaned.error };

  const saved = await setHeadline(workspaceId, assetId, cleaned.headline);
  if (!saved) return { ok: false, error: "That version isn't available anymore." };

  refresh();
  return { ok: true };
}

const retryInput = z.object({ generationId: z.uuid(), idempotencyKey: idempotencyKeySchema });

/** Retry one failed variation: a new job in the same slot, costing 1 (the failure refunded it). Pressing twice makes one. */
export async function retryGeneration(input: unknown): Promise<ChatActionResult> {
  const session = await requireWorkspace();
  const parsed = retryInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Couldn't retry that variation." };
  const { payer, entitlements } = await payerFor(session);
  const refused = planRefusal(entitlements);
  if (refused) return { ok: false, error: refused };

  const result = await unlessClosing(() => queueRetry(payer, parsed.data));
  if (result === "closing") return { ok: false, error: closingMessage };
  if (result.kind === "not_found") return { ok: false, error: "That variation isn't available anymore." };
  if (result.kind === "not_failed") return { ok: false, error: "Only a failed variation can be retried." };
  if (result.kind === "no_credits" || result.kind === "too_old") return { ok: false, error: queueRefusal(result, entitlements) };
  if (result.kind === "queued") {
    const generationId = result.generationId;
    after(() => runJob(session.workspaceId, generationId).catch((error) => console.error(`[job ${generationId}] runner crashed`, error)));
  }

  refresh();
  return { ok: true };
}

const deleteChatInput = z.object({ chatId: z.uuid() });

/**
 * Deletes a chat of the open workspace (plan 13): hidden at once for everyone in it, then
 * its images and rows are purged after the response, or by npm run sweep once its last job
 * finishes. In a team, only the person who started it or a team admin may. Generations it
 * used stay spent. Already gone counts as done, so a double click is harmless.
 */
export async function deleteChat(input: unknown): Promise<ChatActionResult> {
  const session = await requireWorkspace();
  const parsed = deleteChatInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Couldn't delete that chat." };
  const { chatId } = parsed.data;

  const result = await softDeleteChat(session, chatId);
  if (result === "not_allowed") return { ok: false, error: "Only the person who started this chat or a team admin can delete it." };
  if (result === "deleted") {
    // After the response and the commit (invariant 5). A failure or a running job leaves it for the sweep.
    after(() =>
      purgeChat(session.workspaceId, chatId).catch((error) => console.error(`[chat ${chatId}] purge failed; npm run sweep tries again`, error)),
    );
  }

  refresh();
  return { ok: true };
}
