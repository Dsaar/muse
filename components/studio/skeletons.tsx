import { cn } from "@/components/ui/cn";
import { CornerFrame } from "@/components/ui/corner-frame";
import { Panel } from "@/components/ui/panel";

export function Block({ className }: { className?: string }) {
  return <div aria-hidden className={cn("rounded-lg bg-sand motion-safe:animate-pulse", className)} />;
}

export function HeaderSkeleton() {
  return <div aria-hidden className="h-17 shrink-0 rounded-2xl border border-line bg-paper md:h-18.5" />;
}

export function ChatListSkeleton() {
  return (
    <div role="status" aria-label="Loading chats" className="flex flex-col gap-4 py-2">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="flex items-center gap-3.5">
          <Block className="size-16 shrink-0" />
          <div className="flex flex-1 flex-col gap-2">
            <Block className="h-4 w-3/4" />
            <Block className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** The conversation and preview columns while a chat loads. */
export function WorkspaceSkeleton() {
  return (
    <>
      <Panel label="Loading the conversation" inset="frame" className="md:min-h-0">
        <CornerFrame className="flex h-full flex-col gap-6 p-4 md:p-6" corners={["tr", "bl", "br"]}>
          <Block className="h-8 w-64 rounded-full" />
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex gap-4">
              <Block className="size-10 shrink-0 rounded-full" />
              <Block className="h-18 flex-1 rounded-xl" />
            </div>
          ))}
          <Block className="mt-auto h-12.5 rounded-2xl" />
        </CornerFrame>
      </Panel>
      <Panel label="Loading the preview" inset="frame" className="max-md:hidden md:min-h-0">
        <CornerFrame className="flex h-full flex-col gap-5 p-6">
          <Block className="min-h-0 flex-1 rounded-xl" />
          <Block className="h-10 rounded-full" />
        </CornerFrame>
      </Panel>
    </>
  );
}
