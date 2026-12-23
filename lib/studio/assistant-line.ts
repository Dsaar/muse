import type { GenerationStatus, MessageKind } from "@/lib/data/types";

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * The assistant's reply to a prompt, built from its generations' statuses.
 * There's no language model: the app says what happened, nothing more.
 */
export function assistantLine(kind: MessageKind, statuses: GenerationStatus[]): string {
  const total = statuses.length;
  const count = (status: GenerationStatus) => statuses.filter((s) => s === status).length;
  const done = count("succeeded");
  const failed = count("failed");
  const running = count("running");
  const queued = count("queued");
  // Every kind but Generate makes one result from one image.
  const thing = kind === "generate" ? "variation" : "edit";

  const refund = failed === 1 ? "its credit was refunded" : "their credits were refunded";

  if (queued === total) return `Waiting to start ${plural(total, thing)}.`;
  if (done === total) return kind === "generate" ? `Here are ${plural(total, thing)}.` : "Here's your edit.";
  if (failed === total) {
    if (total === 1) return "That didn't work, and its credit was refunded.";
    return `${total === 2 ? "Both" : `All ${total}`} failed, and ${refund}.`;
  }

  const inFlight = running + queued;
  if (inFlight > 0) {
    const parts = [`Making ${plural(total, thing)}…`];
    if (done > 0) parts.push(`${done} done.`);
    if (failed > 0) parts.push(`${failed} failed, and ${refund}.`);
    return parts.join(" ");
  }
  return `${done} of ${total} done. ${failed} failed, and ${refund}.`;
}
