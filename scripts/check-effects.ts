/*
 * npm run check:effects
 *
 * Proves on the real Cloudinary account, with no AI at all, the mechanics plan 08's
 * Background and Remove jobs rest on: a signed derived URL of an authenticated image,
 * percent-encoded text inside a signed text layer (signed as sent), an effect prompt
 * signed over its decoded form (the encoded signature is refused), Cloudinary uploading from our own
 * signed URL into an authenticated asset, a repeat upload with overwrite=false changing
 * nothing, and X-Cld-Error being read as a failure. Plan 10 adds the headline overlay
 * (Chakra Petch from Google Fonts, double-encoded text, a shadow), a tampered signature on
 * it, the format crops at their exact sizes, and the named JPG download. Each check prints
 * ✅ or ❌, and any ❌ exits 1. The headline images are saved to a temp folder for a look.
 *
 * Costs: 1 fixture upload, 2 uploads from a URL, and about 13 standard derived images.
 * Every image it makes is deleted, even when a check fails.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { downloadDelivery, downloadName, formatFrame, presentation } from "../lib/actions/presentation";
import { checkEffect, effectUrl, saveEffect } from "../lib/cloudinary/effects";
import { findAs, resultPublicId } from "../lib/cloudinary/generation";
import { deliveryGet, unixSeconds, uploadApiPost } from "../lib/cloudinary/http";
import { destroyImage } from "../lib/cloudinary/uploads";
import { signedEncodedUrl, signedImageUrl } from "../lib/cloudinary/urls";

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

    // f. Plan 10: the headline overlay, drawn by a signed URL. Saved locally to look at.
    const look = await mkdtemp(join(tmpdir(), "admuse-headline-"));
    const size = { width: source.width, height: source.height };
    for (const [file, format, headline] of [
      ["headline-4x5.jpg", "4:5", "Café, 50% off / it's (new)!"],
      ["headline-1x1.jpg", "1:1", "“Small batch” — since 1998… & more"],
    ] as const) {
      const { transformation } = presentation(format, size, headline, size.width);
      const url = signedEncodedUrl(source, `${transformation}/f_jpg/q_90`);
      const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
      const bytes = Buffer.from(await response.arrayBuffer());
      if (response.ok) await writeFile(join(look, file), bytes);
      report(
        response.status === 200 && response.headers.get("content-type") === "image/jpeg",
        `f. A signed headline overlay in Chakra Petch draws (${format}, ${JSON.stringify(headline)})`,
        `HTTP ${response.status} ${response.headers.get("x-cld-error") ?? ""} ${response.ok ? join(look, file) : ""}`,
      );
    }
    const overlay = presentation("4:5", size, "Built for rain", size.width).transformation;
    // Signed as sent, the Google font name (Chakra%20Petch) is refused: why presentation URLs sign the decoded path.
    const asSent = await deliveryGet(signedImageUrl(source, overlay), 30_000);
    report(asSent.status === 401, "   Signed as sent, a Google font layer is refused (why these sign the decoded path)", `HTTP ${asSent.status} ${asSent.error ?? ""}`);
    const overlayUrl = signedEncodedUrl(source, overlay);
    const tampered = overlayUrl.replace(/\/s--([^/]{8})--\//, (_, sig: string) => `/s--${sig[0] === "A" ? "B" : "A"}${sig.slice(1)}--/`);
    const tamperedAnswer = await deliveryGet(tampered, 30_000);
    report(tamperedAnswer.status === 401, "   A tampered signature on a headline URL is refused", `HTTP ${tamperedAnswer.status}`);

    // g. The format crops come out at exactly the frame formatFrame promises (fl_getinfo answers JSON).
    for (const format of ["4:5", "1:1"] as const) {
      const frame = formatFrame(format, size);
      const response = await fetch(signedImageUrl(source, `${frame.crop}/fl_getinfo`), { cache: "no-store", signal: AbortSignal.timeout(30_000) });
      const info = response.ok ? ((await response.json()) as { output?: { width?: number; height?: number } }) : null;
      report(
        info?.output?.width === frame.width && info?.output?.height === frame.height,
        `g. The ${format} crop (${frame.crop}) comes out at ${frame.width}×${frame.height}`,
        `HTTP ${response.status} ${response.headers.get("x-cld-error") ?? ""} output ${info?.output?.width}×${info?.output?.height}`,
      );
    }

    // h. The download: a JPG at q_90, named by fl_attachment.
    const name = downloadName({ title: "Crème brûlée, été!", variation: 1, version: 2, format: "4:5" });
    const downloadUrl = signedEncodedUrl(source, `${presentation("4:5", size, "Built for rain", size.width).transformation}/${downloadDelivery(name)}`);
    const download = await fetch(downloadUrl, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
    await download.body?.cancel().catch(() => undefined);
    const disposition = download.headers.get("content-disposition") ?? "";
    report(
      download.status === 200 && download.headers.get("content-type") === "image/jpeg" && disposition.startsWith("attachment") && disposition.includes(`filename="${name}.jpg"`),
      "h. The download is a JPG attachment with a readable name",
      `HTTP ${download.status} ${download.headers.get("content-type")} ${disposition}`,
    );

    // i. Without hd_download (plan 12), the same download is scaled to 640 px on the long edge, and still signs.
    const crop45 = presentation("4:5", size, null, size.width).transformation;
    const standard = signedEncodedUrl(source, `${crop45}/${downloadDelivery(name, false)}`);
    const standardInfo = await fetch(signedImageUrl(source, `${crop45}/c_limit,w_640,h_640/fl_getinfo`), { cache: "no-store", signal: AbortSignal.timeout(30_000) });
    const standardSize = standardInfo.ok ? ((await standardInfo.json()) as { output?: { width?: number; height?: number } }).output : null;
    const standardDownload = await fetch(standard, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
    await standardDownload.body?.cancel().catch(() => undefined);
    report(
      standardDownload.status === 200 && standardDownload.headers.get("content-type") === "image/jpeg" && Math.max(standardSize?.width ?? 0, standardSize?.height ?? 0) === 640,
      "i. A standard download (Free) is a 640 px JPG, signed",
      `HTTP ${standardDownload.status} ${standardDownload.headers.get("content-type")}, output ${standardSize?.width}×${standardSize?.height}`,
    );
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
