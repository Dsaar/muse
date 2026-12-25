/*
 * npm run check:effects
 *
 * Proves on the real Cloudinary account, with no AI at all, the mechanics plan 08's
 * Background and Remove jobs rest on: a signed derived URL of an authenticated image,
 * percent-encoded text inside a signed text layer (signed as sent), an effect prompt
 * signed over its decoded form (the encoded signature is refused), Cloudinary uploading from our own
 * signed URL into an authenticated asset, a repeat upload with overwrite=false changing
 * nothing, and X-Cld-Error being read as a failure. Each check prints ✅ or ❌, and any ❌
 * exits 1.
 *
 * Costs: 1 fixture upload, 2 uploads from a URL, and about 6 standard derived images.
 * Every image it makes is deleted, even when a check fails.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { checkEffect, effectUrl, saveEffect } from "../lib/cloudinary/effects";
import { findAs, resultPublicId } from "../lib/cloudinary/generation";
import { deliveryGet, unixSeconds, uploadApiPost } from "../lib/cloudinary/http";
import { destroyImage } from "../lib/cloudinary/uploads";
import { signedImageUrl } from "../lib/cloudinary/urls";

const FOLDER = "checks";

let failures = 0;
function report(ok: boolean, name: string, detail: string) {
  if (!ok) failures++;
  console.log(`${ok ? "✅" : "❌"} ${name}\n     ${detail}`);
}

type Made = { publicId: string; type: "authenticated" | "upload" };

async function main() {
  const made: Made[] = [];
  try {
    // The fixture, uploaded authenticated like every real image.
    const sourceId = `${FOLDER}/effects-${randomUUID()}`;
    const bytes = await readFile("scripts/fixtures/product.png");
    const uploaded = await uploadApiPost(
      "/image/upload",
      { asset_folder: FOLDER, overwrite: "false", public_id: sourceId, timestamp: unixSeconds(), type: "authenticated" },
      new Blob([bytes], { type: "image/png" }),
      "product.png",
    );
    made.push({ publicId: sourceId, type: "authenticated" });
    const found = await findAs("authenticated", sourceId);
    if (uploaded.status !== 200 || !found.found || !found.image) throw new Error(`Fixture upload failed: HTTP ${uploaded.status}`);
    const source = found.image;

    // a. A signed derived URL answers 200, and the same path unsigned answers 401.
    const plain = "c_limit,w_64";
    const signed = effectUrl(source, plain);
    const signedAnswer = await deliveryGet(signed, 30_000);
    const unsignedAnswer = await deliveryGet(signed.replace(/\/s--[^/]+--\//, "/"), 30_000);
    report(
      signedAnswer.status === 200 && unsignedAnswer.status === 401,
      "a. A signed derived URL works, and the unsigned one is refused",
      `signed ${signedAnswer.status}, unsigned ${unsignedAnswer.status}`,
    );
    const done = await checkEffect(source, plain);
    report(done.kind === "done", "   checkEffect reads 200 as done", done.kind);

    // b. Percent-encoded text inside a signed transformation: the signature covers it as sent.
    for (const text of ["a%20b%27c", "caf%C3%A9%20cup"]) {
      const overlay = `l_text:Arial_40:${text}/fl_layer_apply,g_center`;
      const answer = await deliveryGet(effectUrl(source, overlay), 30_000);
      report(answer.status === 200, `b. Signed encoded text works (${text})`, `HTTP ${answer.status} ${answer.error ?? ""}`);
    }

    // c. Saving a derived image: Cloudinary uploads from our signed URL into generations/<id>.
    const generationId = randomUUID();
    const resultId = resultPublicId(generationId);
    made.push({ publicId: resultId, type: "authenticated" });
    const saved = await saveEffect(generationId, source, plain);
    report(
      saved.found && saved.type === "authenticated" && saved.image !== null && saved.image.width === 64,
      "c. saveEffect stores the derived image as its own authenticated asset",
      saved.found && saved.image ? `${resultId} ${saved.image.width}×${saved.image.height} ${saved.image.format} v${saved.image.version}` : "not found",
    );

    // d. A repeat upload with overwrite=false changes nothing, and saveEffect again finds the same image.
    const before = saved.found && saved.image ? saved.image.version : 0;
    const repeat = await uploadApiPost(
      "/image/upload",
      { asset_folder: "generations", overwrite: "false", public_id: resultId, timestamp: unixSeconds(), type: "authenticated" },
      effectUrl(source, "c_limit,w_32"),
      undefined,
      60_000,
    );
    const after = await findAs("authenticated", resultId);
    const afterVersion = after.found && after.image ? after.image.version : -1;
    const afterWidth = after.found && after.image ? after.image.width : -1;
    report(
      afterVersion === before && afterWidth === 64,
      "d. A repeat upload with overwrite=false leaves the saved image as it was",
      `HTTP ${repeat.status} existing=${String((repeat.body as { existing?: unknown } | null)?.existing)}, version ${before} → ${afterVersion}, width ${afterWidth}`,
    );
    const again = await saveEffect(generationId, source, plain);
    report(again.found && again.image?.version === before, "   saveEffect again finds it and uploads nothing", again.found ? "found" : "not found");

    // e. Refusals come back as failures with Cloudinary's reason. Neither generates anything.
    // On a missing image, Cloudinary checks the signature first: a wrong one is 401, a right one 404. Free either way.
    const missing = { publicId: `${FOLDER}/missing-${randomUUID()}`, version: 1, format: "png" };
    const effect = "e_gen_remove:prompt_the%20cup;remove-shadow_true";
    // The refused one goes first: the CDN caches a missing image's 404 by path, whatever the signature.
    const encodedSigned = await deliveryGet(signedImageUrl(missing, effect), 30_000);
    report(
      encodedSigned.status === 401,
      "e. An effect signed over its encoded prompt is refused (why effect URLs sign the decoded path)",
      `HTTP ${encodedSigned.status} ${encodedSigned.error ?? ""}`,
    );
    const gone = await checkEffect(missing, effect);
    report(
      gone.kind === "failed" && gone.message.startsWith("Resource not found"),
      "   Signed over the decoded prompt, it's accepted, and a missing image fails with X-Cld-Error",
      gone.kind === "failed" ? gone.message : gone.kind,
    );
    const bad = await checkEffect(source, "w_abc");
    report(bad.kind === "failed", "   A malformed transformation fails with X-Cld-Error", bad.kind === "failed" ? bad.message : bad.kind);
  } finally {
    for (const item of made) await destroyImage(item.publicId, item.type).catch(() => "error");
    const left = await Promise.all(made.map((item) => findAs(item.type, item.publicId)));
    report(left.every((l) => !l.found), "Nothing left behind in Cloudinary", `${left.filter((l) => l.found).length} image(s) left`);
  }
  process.exitCode = failures ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
