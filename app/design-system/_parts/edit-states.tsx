"use client";

import { useState } from "react";
import { Composer } from "@/components/studio/composer";
import { VersionStrip } from "@/components/studio/version-strip";
import type { Asset } from "@/lib/data/types";
import type { EditKind } from "@/lib/studio/rules";

// placeholder: cropped from design board
const image = { src: "/design-system/perfume.jpg", width: 125, height: 130, alt: "Placeholder: a perfume bottle" };
const version = (n: number): Asset => ({ id: `v${n}`, full: image, thumb: image, parentId: n > 1 ? `v${n - 1}` : null, version: n, variation: 1, headline: null, views: { "1:1": image, "4:5": image, "16:9": null }, fill: null });
const short = [1, 2, 3].map(version);
const long = [1, 2, 3, 4, 5, 6, 7, 8].map(version);

/** The composer in edit mode for each pill, with no version picked, and while an edit runs. Nothing is sent. */
function EditComposer({ kind, target = true, blocker = null }: { kind: EditKind; target?: boolean; blocker?: string | null }) {
  const [current, setCurrent] = useState<EditKind>(kind);
  return (
    <Composer
      mode="chat"
      variations={2}
      hasSelection={target}
      generateBlocker={blocker}
      edit={{
        kind: current,
        target: target ? { thumb: image, label: "Variation 1 · V2", version: 2 } : null,
        onKindChange: setCurrent,
        onStop: () => {},
        onSend: async () => false,
      }}
    />
  );
}

/** Plan 08: edit mode (Edit, Background, Remove), and the version strip, short, long and selected. */
export function EditStates() {
  const [selected, setSelected] = useState("v2");
  return (
    <div className="grid gap-8 md:grid-cols-2">
      <EditComposer kind="edit" />
      <EditComposer kind="background" />
      <EditComposer kind="remove" />
      <EditComposer kind="edit" target={false} blocker="Wait for this edit to finish" />
      <VersionStrip versions={short} selectedId={selected} onSelect={setSelected} />
      <VersionStrip versions={long} selectedId="v6" />
    </div>
  );
}
