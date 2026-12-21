import { Plus, Zap } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";
import { RecentChatsSheet } from "./recent-chats-sheet";

/** The conversation's top row: the recent chats button below 1280 px, the product tag, and the sample data label. */
export function ConversationTopBar({ sample }: { sample: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <RecentChatsSheet className="xl:hidden" />
      <Tag tone="wash" icon={Zap}>
        AI product ad generator
      </Tag>
      {sample ? (
        <Tag size="sm" className="max-md:order-last">
          Sample data
        </Tag>
      ) : null}
      <ButtonLink href="/studio" size="sm" icon={Plus} className="ml-auto md:hidden">
        New
      </ButtonLink>
    </div>
  );
}
