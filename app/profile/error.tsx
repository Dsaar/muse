"use client";

import { RotateCcw } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { CornerFrame } from "@/components/ui/corner-frame";
import { Panel } from "@/components/ui/panel";

/** When the profile fails to load (plan 13). The header stays; only the page is replaced. */
export default function ProfileError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Panel label="Something went wrong" inset="frame" className="lg:mx-7.5">
      <CornerFrame className="flex min-h-80 flex-col items-center justify-center gap-4 p-8 text-center">
        <h1 className="font-mono text-nav uppercase">Something went wrong</h1>
        <p className="max-w-80 text-sm text-ink-muted">Couldn&apos;t load your profile.</p>
        <Button icon={RotateCcw} onClick={() => retry()}>
          Try again
        </Button>
      </CornerFrame>
    </Panel>
  );
}
