import { User } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { LogoMark } from "@/components/ui/logo";
import { LocalTime } from "./local-time";

type MessageBubbleProps = {
  from: "user" | "assistant";
  time?: Date;
  children: React.ReactNode;
};

/** What a message with no prompt shows in its bubble: Generate (plan 07), or Background (plan 08). */
export function NoPromptNote({ text = "No prompt. Art directed from your photo." }: { text?: string }) {
  return <span className="text-ink-muted">{text}</span>;
}

/** One line of the conversation: an avatar and a bordered bubble with the time at the bottom right. */
export function MessageBubble({ from, time, children }: MessageBubbleProps) {
  return (
    <div className="flex items-start gap-3 md:gap-4">
      {from === "user" ? (
        <Avatar icon={User} alt="You" className="size-10" />
      ) : (
        <Avatar tone="paper" alt="AdMuse" className="size-10">
          <LogoMark size="sm" />
        </Avatar>
      )}
      <div className="flex min-w-0 flex-1 flex-wrap items-end justify-between gap-x-4 gap-y-1 rounded-xl border border-line-faint px-4 py-3 md:px-5 md:py-3.5">
        <div className="min-w-0 whitespace-pre-line text-body leading-snug">{children}</div>
        {time ? <LocalTime date={time} className="ml-auto shrink-0 font-mono text-code" /> : null}
      </div>
    </div>
  );
}
