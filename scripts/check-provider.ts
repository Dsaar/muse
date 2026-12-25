/*
 * npm run check:provider
 *
 * One real generation through our own provider code (lib/cloudinary/generation.ts), on
 * the real account, to prove the request, the task checks, the rename to authenticated
 * and the signed delivery all work. It costs 1 generation, so it asks first (pass --yes
 * to skip the question).
 *
 * It uploads scripts/fixtures/product.png (a bottle drawn by a script) as an authenticated
 * image under checks/, generates one ad from it, prints what Cloudinary answered and how
 * long each part took, then deletes both images, even when a check fails.
 * --save <file> keeps a local copy of the result to look at.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { buildBrief } from "../lib/actions/brief";
import { generateRequest, GENERATE_MODEL } from "../lib/actions/generate";
import { checkGeneration, findResult, makePrivate, resultPublicId, startGeneration } from "../lib/cloudinary/generation";
import { adminGet, generateApi, unixSeconds, uploadApiPost } from "../lib/cloudinary/http";
import { destroyImage } from "../lib/cloudinary/uploads";
import { signedImageUrl } from "../lib/cloudinary/urls";

const POLL_MS = 2000;
const DEADLINE_MS = 3 * 60_000;

let failures = 0;
function report(ok: boolean, name: string, detail: string) {
  if (!ok) failures++;
  console.log(`${ok ? "✅" : "❌"} ${name}\n     ${detail}`);
}

async function confirm(): Promise<boolean> {
  if (process.argv.includes("--yes")) return true;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`This makes 1 real generation with ${GENERATE_MODEL}. Go ahead? [y/N] `);
  rl.close();
  return answer.trim().toLowerCase() === "y";
}

const seconds = (since: number) => `${((Date.now() - since) / 1000).toFixed(1)} s`;

async function main() {
  if (!(await confirm())) {
    console.log("Nothing spent.");
    return;
  }

  const fixtureId = `checks/provider-${randomUUID()}`;
  const generationId = randomUUID();
  const resultId = resultPublicId(generationId);

  try {
    // 1. The product photo, private, like a user's upload.
    const photo = new Blob([readFileSync("scripts/fixtures/product.png")], { type: "image/png" });
    const uploaded = await uploadApiPost(
      "/image/upload",
      { asset_folder: "checks", overwrite: "false", public_id: fixtureId, timestamp: unixSeconds(), type: "authenticated" },
      photo,
      "product.png",
    );
    const assetId = (uploaded.body as { asset_id?: string } | null)?.asset_id;
    report(uploaded.status === 200 && !!assetId, "Fixture photo uploaded as authenticated", `HTTP ${uploaded.status}`);
    if (!assetId) return;

    // 2. Start once.
    const started = Date.now();
    const { prompt } = buildBrief({ userPrompt: "On a sunlit marble kitchen counter, soft morning light, lemons beside it", facts: null, slot: 1 });
    const request = generateRequest({ generationId, sourceAssetId: assetId, prompt });
    const start = await startGeneration(request);
    report(start.kind === "started", "Start accepted", `${JSON.stringify(start)} in ${seconds(started)}`);
    if (start.kind !== "started") return;

    // 3. Check every 2 s, printing each status the task reports.
    let outcome = await checkGeneration(start.taskId);
    const seen = new Set<string>();
    while (outcome.kind === "pending" && Date.now() - started < DEADLINE_MS) {
      const raw = await generateApi("GET", `/tasks/${start.taskId}`);
      const status = (raw.body as { data?: { status?: string } } | null)?.data?.status ?? "?";
      if (!seen.has(status)) console.log(`     task status "${status}" at ${seconds(started)}`);
      seen.add(status);
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      outcome = await checkGeneration(start.taskId);
    }
    report(outcome.kind === "done", "Task finished with a stored image", `${outcome.kind} after ${seconds(started)}`);

    // The finished task, raw, so the parser can be checked against it.
    const finalTask = await generateApi("GET", `/tasks/${start.taskId}`);
    console.log("     final task body:", JSON.stringify(finalTask.body, null, 1).replace(/\n/g, "\n     "));
    if (outcome.kind !== "done") return;

    // 4. Where it landed, then private.
    const landed = await findResult(generationId);
    report(landed.found, "Result found at its deterministic public id", landed.found ? `${landed.type}/${resultId}` : "missing");
    const renameStart = Date.now();
    const done = await makePrivate(generationId);
    report(done.found && done.type === "authenticated" && done.image !== null, "Result renamed to authenticated", `${JSON.stringify(done)} in ${seconds(renameStart)}`);
    const publicCopy = await adminGet(`/resources/image/upload/${resultId}`);
    report(publicCopy.status === 404, "No public copy left", `upload/${resultId} answers ${publicCopy.status}`);
    const again = await makePrivate(generationId);
    report(again.found && again.type === "authenticated", "makePrivate is safe to repeat", again.found ? again.type : "missing");

    // 5. Only signed URLs deliver it.
    if (done.found && done.image) {
      const signed = signedImageUrl(done.image, "c_limit,w_1600/f_webp/q_auto");
      const signedAnswer = await fetch(signed, { signal: AbortSignal.timeout(30_000) });
      report(signedAnswer.status === 200, "Signed URL delivers it", `HTTP ${signedAnswer.status}`);
      const saveAt = process.argv.indexOf("--save");
      if (saveAt > 0 && process.argv[saveAt + 1] && signedAnswer.ok) {
        writeFileSync(process.argv[saveAt + 1], Buffer.from(await signedAnswer.arrayBuffer()));
        console.log(`     saved a copy to ${process.argv[saveAt + 1]}`);
      }
      const unsigned = signed.replace(/\/s--[^/]+--/, "");
      const unsignedAnswer = await fetch(unsigned, { signal: AbortSignal.timeout(15_000) });
      report(unsignedAnswer.status === 401, "Unsigned URL is refused", `HTTP ${unsignedAnswer.status}`);
    }
  } finally {
    for (const [id, type] of [
      [resultId, "authenticated"],
      [resultId, "upload"],
      [fixtureId, "authenticated"],
    ] as const) {
      const result = await destroyImage(id, type).catch((error) => String(error));
      if (result !== "not found") console.log(`     cleanup ${type}/${id}: ${result}`);
    }
  }
}

main()
  .catch((error) => {
    failures++;
    console.error(error);
  })
  .finally(() => {
    console.log(failures ? `\n${failures} check(s) failed.` : "\nAll provider checks passed.");
    process.exit(failures ? 1 : 0);
  });
