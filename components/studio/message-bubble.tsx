import { User } from "lucide-react";
import type { Sender } from "@/lib/data/types";
import { Avatar } from "@/components/ui/avatar";
import { LogoMark } from "@/components/ui/logo";
import { LocalTime } from "./local-time";

type MessageBubbleProps = {
  from: "user" | "assistant";
  /** Who sent a user turn, in team chats (plan 09): their photo (or initial) and name above the text. */
  sender?: Sender | null;
  time?: Date;
  children: React.ReactNode;
};

/** What a message with no prompt shows in its bubble: Generate (plan 07), or Background (plan 08). */
export function NoPromptNote({ text = "No prompt. Art directed from your photo." }: { text?: string }) {
  return <span className="text-ink-muted">{text}</span>;
}

/** The avatar of a user turn: a teammate's photo or initial, or the plain person icon for you and for an unknown sender. */
function SenderAvatar({ sender }: { sender: MessageBubbleProps["sender"] }) {
  if (!sender || sender.isYou) return <Avatar icon={User} alt="You" className="size-10" />;
  if (sender.image) return <Avatar src={sender.image} alt={sender.name} className="size-10" />;
  if (!sender.known) return <Avatar icon={User} alt={sender.name} className="size-10" />;
  return <Avatar initials={sender.name.charAt(0)} alt={sender.name} className="size-10" />;
}

/** One line of the conversation: an avatar and a bordered bubble with the time at the bottom right. */
export function MessageBubble({ from, sender, time, children }: MessageBubbleProps) {
  return (
    <div className="flex items-start gap-3 md:gap-4">
      {from === "user" ? (
        <SenderAvatar sender={sender} />
      ) : (
        <Avatar tone="paper" alt="AdMuse" className="size-10">
          <LogoMark size="sm" />
        </Avatar>
      )}
      <div className="flex min-w-0 flex-1 flex-wrap items-end justify-between gap-x-4 gap-y-1 rounded-xl border border-line-faint px-4 py-3 md:px-5 md:py-3.5">
        <div className="min-w-0 whitespace-pre-line text-body leading-snug">
          {sender ? <span className="mb-1 block font-mono text-xs uppercase text-ink-muted">{sender.name}</span> : null}
          {children}
        </div>
        {time ? <LocalTime date={time} className="ml-auto shrink-0 font-mono text-code" /> : null}
      </div>
    </div>
  );
}
