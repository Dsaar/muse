import { Plus } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { CornerFrame } from "@/components/ui/corner-frame";
import { Panel } from "@/components/ui/panel";

/** The same answer for a chat that doesn't exist and one that isn't yours. */
export default function ChatNotFound() {
  return (
    <Panel label="Chat not found" inset="frame" className="md:col-span-2 md:min-h-0">
      <CornerFrame className="flex h-full min-h-80 flex-col items-center justify-center gap-4 p-8 text-center">
        <h1 className="font-mono text-nav uppercase">Chat not found</h1>
        <p className="max-w-80 text-sm text-ink-muted">It may have been deleted, or the link is wrong.</p>
        <ButtonLink href="/studio" variant="ghost" icon={Plus}>
          New chat
        </ButtonLink>
      </CornerFrame>
    </Panel>
  );
}
