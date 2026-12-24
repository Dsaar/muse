/*
 * npm run setup:cloudinary
 *
 * Creates or fixes the upload preset Image Generation saves results with (plan 06).
 * Idempotent: a second run reports "already correct". Costs 1 to 2 Admin API calls.
 *
 *   - signed only (unsigned=false), so nobody can upload with it from a browser
 *   - asset_folder=generations, because the account uses dynamic folders and a slashed
 *     public_id alone doesn't place the image in the Media Library
 *   - overwrite=false, so nothing replaces an existing result
 *
 * Image Generation ignores a preset's type, so results still land as public `upload`
 * images and the job renames them (lib/cloudinary/generation.ts).
 */
import "dotenv/config";
import { adminGet, adminWrite } from "../lib/cloudinary/http";
import { RESULTS_PRESET } from "../lib/cloudinary/generation";

const wanted = { unsigned: "false", asset_folder: "generations", overwrite: "false", tags: "admuse,generated" };

type Preset = { name?: string; unsigned?: boolean; settings?: Record<string, unknown> };

function matches(preset: Preset): boolean {
  const s = preset.settings ?? {};
  const tags = Array.isArray(s.tags) ? s.tags.join(",") : String(s.tags ?? "");
  return preset.unsigned === false && s.asset_folder === wanted.asset_folder && String(s.overwrite) === wanted.overwrite && tags === wanted.tags;
}

async function main() {
  const current = await adminGet(`/upload_presets/${RESULTS_PRESET}`);
  if (current.status === 200 && matches(current.body as Preset)) {
    console.log(`✅ ${RESULTS_PRESET}: already correct`);
    return;
  }
  const answer =
    current.status === 404
      ? await adminWrite("POST", "/upload_presets", { name: RESULTS_PRESET, ...wanted })
      : await adminWrite("PUT", `/upload_presets/${RESULTS_PRESET}`, wanted);
  if (answer.status !== 200) {
    console.error(`❌ ${RESULTS_PRESET}: HTTP ${answer.status}`, answer.body);
    process.exit(1);
  }
  const check = await adminGet(`/upload_presets/${RESULTS_PRESET}`);
  const ok = check.status === 200 && matches(check.body as Preset);
  console.log(`${ok ? "✅" : "❌"} ${RESULTS_PRESET}: ${current.status === 404 ? "created" : "fixed"}`, ok ? "" : check.body);
  if (!ok) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
