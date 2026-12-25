/*
 * The version strip's line (plan 08). An ad's history is a tree: each edit's parent is
 * the version it came from, and any version can be edited again, which starts a branch.
 * The strip shows one path through it: from the original variation (V1) up to the
 * selected version, then forward along the newest child at each step, like a browser's
 * back and forward. Other branches stay in the conversation.
 *
 * `done` is every done result in the chat, oldest first (message order), so the newest
 * child is the last one in the list. The product photo isn't in it, so a variation's
 * walk up stops there.
 */

type Node = { id: string; parentId: string | null };

/** The ids on the selected version's line, from V1. Empty when the selection isn't a done result. */
export function versionLine(done: readonly Node[], selectedId: string | null): string[] {
  const byId = new Map(done.map((node) => [node.id, node]));
  const selected = selectedId ? byId.get(selectedId) : undefined;
  if (!selected) return [];

  const seen = new Set<string>();
  const back: string[] = [];
  for (let node: Node | undefined = selected; node && !seen.has(node.id); node = node.parentId ? byId.get(node.parentId) : undefined) {
    seen.add(node.id);
    back.push(node.id);
  }
  const line = back.reverse();

  for (let current = selected.id; ; ) {
    const newest = done.findLast((node) => node.parentId === current && !seen.has(node.id));
    if (!newest) break;
    seen.add(newest.id);
    line.push(newest.id);
    current = newest.id;
  }
  return line;
}

/** "Variation 1 · V2": which ad a version grew from, and how many steps from it. */
export function versionLabel(variation: number, version: number): string {
  return `Variation ${variation} · V${version}`;
}
