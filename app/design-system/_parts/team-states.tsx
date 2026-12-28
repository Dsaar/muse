import { MessageBubble } from "@/components/studio/message-bubble";
import { TeamSwitcherPlaceholder } from "@/components/studio/team-switcher";
import avatar from "@/public/design-system/avatar.jpg";

/*
 * Plan 09: the team switcher while Clerk loads (the live one needs a session, so it isn't
 * shown here), and a team chat's user turns for each kind of sender. Personal turns look
 * as they always have, with no name.
 */
export function TeamStates() {
  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <div className="flex flex-col gap-4">
        <span className="font-mono text-xs uppercase text-ink-muted">Switcher, loading: header (below 1280 px), then sidebar</span>
        <TeamSwitcherPlaceholder variant="header" />
        <div className="w-64">
          <TeamSwitcherPlaceholder variant="sidebar" />
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <MessageBubble from="user" sender={{ name: "You", image: null, isYou: true, known: true }}>
          A calm, premium launch ad for our perfume.
        </MessageBubble>
        <MessageBubble from="user" sender={{ name: "Ben", image: avatar.src, isYou: false, known: true }}>
          Same bottle, on dark green velvet. (A teammate with a photo; placeholder photo.)
        </MessageBubble>
        <MessageBubble from="user" sender={{ name: "Ada", image: null, isYou: false, known: true }}>
          A teammate without a photo shows their initial.
        </MessageBubble>
        <MessageBubble from="user" sender={{ name: "Teammate", image: null, isYou: false, known: false }}>
          Clerk didn&apos;t answer in 3 s, so the name is unknown.
        </MessageBubble>
        <MessageBubble from="user" sender={{ name: "Former member", image: null, isYou: false, known: false }}>
          The sender&apos;s account was deleted; the prompt stays with the team.
        </MessageBubble>
      </div>
    </div>
  );
}
