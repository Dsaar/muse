import type { GenerationStatus, MessageKind } from "@/lib/data/types";

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

type Job = { status: GenerationStatus; refunded: boolean };

/**
 * The assistant's reply to a prompt, built from its generations. There's no language
 * model: the app says what happened, nothing more. Credits are mentioned only when a
 * failed job really gave one back (a refund entry, plan 12; jobs from before billing cost 0).
 */
export function assistantLine(kind: MessageKind, jobs: Job[]): string {
  const total = jobs.length;
  const count = (status: GenerationStatus) => jobs.filter((j) => j.status === status).length;
  const done = count("succeeded");
  const failed = count("failed");
  const running = count("running");
  const queued = count("queued");
  const refunded = jobs.some((j) => j.status === "failed" && j.refunded);
  // Every kind but Generate makes one result from one image.
  const thing = kind === "generate" ? "variation" : "edit";

  const after = (n: number) =>
    refunded ? (n === 1 ? "its credit was refunded" : "their credits were refunded") : n === 1 ? "Retry it below" : "Retry them below";

  if (queued === total) return `Waiting to start ${plural(total, thing)}.`;
  if (done === total) return kind === "generate" ? `Here are ${plural(total, thing)}.` : "Here's your edit.";
  if (failed === total) {
    if (refunded) {
      if (total === 1) return "That didn't work, and its credit was refunded.";
      return `${total === 2 ? "Both" : `All ${total}`} failed, and ${after(total)}.`;
    }
    if (total === 1) return "That didn't work. Retry it below.";
    return `${total === 2 ? "Both" : `All ${total}`} failed. ${after(total)}.`;
  }

  const failedPart = refunded ? `${failed} failed, and ${after(failed)}.` : `${failed} failed. ${after(failed)}.`;
  const inFlight = running + queued;
  if (inFlight > 0) {
    const parts = [`Making ${plural(total, thing)}…`];
    if (done > 0) parts.push(`${done} done.`);
    if (failed > 0) parts.push(failedPart);
    return parts.join(" ");
  }
  return `${done} of ${total} done. ${failedPart}`;
}
