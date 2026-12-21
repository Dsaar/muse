"use client";

import { RotateCcw } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { CornerFrame } from "@/components/ui/corner-frame";
import { Panel } from "@/components/ui/panel";

/** When a studio page fails to load. The header and chat list stay; only the columns are replaced. */
export default function StudioError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Panel label="Something went wrong" inset="frame" className="md:col-span-2 md:min-h-0">
      <CornerFrame className="flex h-full min-h-80 flex-col items-center justify-center gap-4 p-8 text-center">
        <h1 className="font-mono text-nav uppercase">Something went wrong</h1>
        <p className="max-w-80 text-sm text-ink-muted">This chat didn&apos;t load. Nothing was charged.</p>
        <Button icon={RotateCcw} onClick={() => retry()}>
          Try again
        </Button>
      </CornerFrame>
    </Panel>
  );
}
