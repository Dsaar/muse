/*
 * npm run check:vision
 *
 * One real AI Vision read through our own code (lib/cloudinary/vision.ts), on the real
 * account (plan 07). It spends add-on tokens, so it asks first (--yes skips the question).
 *
 * It uploads scripts/fixtures/product.png as an authenticated image under checks/, reads
 * it through a signed URL (the app's way, with no Admin API call), prints the latency,
 * the tokens, the raw answer and the parsed facts, then deletes the photo. Only if the
 * signed URL is refused does it offer a second read by asset_id, and it asks again.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { analysisApi, unixSeconds, uploadApiPost } from "../lib/cloudinary/http";
import { destroyImage } from "../lib/cloudinary/uploads";
import { parseFacts, READ_PROMPT, visionSourceUrl, type VisionSource } from "../lib/cloudinary/vision";

let failures = 0;
function report(ok: boolean, name: string, detail: string) {
  if (!ok) failures++;
  console.log(`${ok ? "✅" : "❌"} ${name}\n     ${detail}`);
}

async function ask(question: string): Promise<boolean> {
  if (process.argv.includes("--yes")) return true;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`${question} [y/N] `);
  rl.close();
  return answer.trim().toLowerCase() === "y";
}

async function readOnce(label: string, source: VisionSource): Promise<boolean> {
  const started = Date.now();
  // The raw answer first, so the parser can be checked against it. This is the one paid call.
  const raw = await analysisApi("/analyze/ai_vision_general", { source, prompts: [READ_PROMPT] }, 30_000);
  const ms = Date.now() - started;
  console.log(`     ${label}: HTTP ${raw.status} in ${(ms / 1000).toFixed(1)} s`);
  console.log("     raw:", JSON.stringify(raw.body, null, 1).replace(/\n/g, "\n     "));
  if (raw.status >= 400) return false;
  const body = raw.body as { data?: { analysis?: { responses?: { value?: string }[] } }; limits?: unknown } | null;
  const value = body?.data?.analysis?.responses?.[0]?.value ?? "";
  const facts = parseFacts(value);
  report(facts !== null, "The answer parses and passes the facts schema", JSON.stringify(facts));
  console.log("     limits:", JSON.stringify(body?.limits));
  return true;
}

async function main() {
  if (!(await ask("This makes 1 real AI Vision read. Go ahead?"))) {
    console.log("Nothing spent.");
    return;
  }

  const fixtureId = `checks/vision-${randomUUID()}`;
  try {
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

    const uri = visionSourceUrl(fixtureId);
    const fetched = await fetch(uri, { signal: AbortSignal.timeout(30_000) });
    report(fetched.status === 200, "The signed source URL delivers the photo", `HTTP ${fetched.status}, ${fetched.headers.get("content-type")}`);

    let source: VisionSource = { uri };
    let accepted = await readOnce("signed uri", source);
    if (!accepted && (await ask("The signed URL was refused. Spend a 2nd read by asset_id?"))) {
      source = { asset_id: assetId };
      accepted = await readOnce("asset_id", source);
    }
    report(accepted, "Vision read the private photo", JSON.stringify(source).slice(0, 120));
  } finally {
    const result = await destroyImage(fixtureId, "authenticated").catch((error) => String(error));
    console.log(`     cleanup authenticated/${fixtureId}: ${result}`);
  }
}

main()
  .catch((error) => {
    failures++;
    console.error(error);
  })
  .finally(() => {
    console.log(failures ? `\n${failures} check(s) failed.` : "\nAll vision checks passed.");
    process.exit(failures ? 1 : 0);
  });
