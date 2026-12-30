"use client";

import { useClerk } from "@clerk/nextjs";
import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { deleteAccount, type DeleteAccountAnswer } from "@/app/profile/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";
import { CONFIRM_WORD } from "@/lib/account/confirm";

/** What to tell the person after each answer. Every one but "deleted" ends with: press again. */
function explain(answer: DeleteAccountAnswer): string | null {
  switch (answer.kind) {
    case "deleted":
      return null;
    case "unconfirmed":
      return `Type ${CONFIRM_WORD} to confirm.`;
    case "sole_admin": {
      const teams = answer.teams.join(", ");
      return answer.dataDeleted
        ? `Your chats and images are deleted, but you're now the only admin of ${teams}. Make someone else an admin, then try again.`
        : `You're the only admin of ${teams}. Make someone else an admin in the team's settings, or delete the team, then try again. Nothing was deleted.`;
    }
    case "check_failed":
      return answer.dataDeleted
        ? "Your chats and images are deleted, but we couldn't check your teams to close your sign in. Try again."
        : "Couldn't check your teams. Nothing was deleted. Try again.";
    case "finishing":
      return "Your last images are still being made. Try again in about 4 minutes. Nothing new can start meanwhile.";
    case "images_failed":
      return "Couldn't delete all your images. Try again: it carries on where it stopped.";
    case "clerk_failed":
      return "Your chats and images are deleted, but we couldn't close your sign in. Try again.";
  }
}

/**
 * Delete account (plan 13): a panel under Account, and a dialog that asks for the typed
 * word. Personal chats, images, usage and the sign in go; prompts sent in teams stay.
 * When it's done, the browser signs out. Any other answer says what's left, and pressing
 * again carries on.
 */
export function DeleteAccountPanel() {
  const clerk = useClerk();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const confirmed = typed.trim() === CONFIRM_WORD;

  function close() {
    if (pending) return;
    setOpen(false);
    setTyped("");
    setMessage(null);
  }

  function confirm() {
    startTransition(async () => {
      try {
        const answer = await deleteAccount({ confirm: typed.trim() });
        if (answer.kind === "deleted") {
          setMessage("Your account is deleted. Signing you out…");
          // Deleting the user ended their session in Clerk too, and signOut() then never settles
          // (plan 13): give it 3 s to clear what's left, then go. The proxy sees no session either way.
          await Promise.race([clerk.signOut().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 3000))]);
          // A full load on purpose, so Clerk's client starts again with no session (a client-side push would keep the dead one).
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign("/sign-in");
          return;
        }
        setMessage(explain(answer));
      } catch {
        setMessage("Something went wrong. Try again: it carries on where it stopped.");
      }
    });
  }

  return (
    <Panel label="Delete account" inset="lg" rounded="2xl">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-8">
        <div className="flex flex-col gap-1">
          <p className="text-plan font-medium">Delete account</p>
          <p className="text-body text-ink-muted">Removes your Personal chats, images and sign in. Team chats stay with their teams.</p>
        </div>
        <Button variant="outline" size="sm-pill" icon={Trash2} onClick={() => setOpen(true)} className="self-start md:self-center">
          Delete account
        </Button>
      </div>

      <Dialog open={open} onClose={close} title="Delete account" side="center">
        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (confirmed && !pending) confirm();
          }}
        >
          <div className="flex flex-col gap-3">
            <p className="font-display text-h2 font-bold">Delete your account?</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-body">
              <li>Your Personal chats and every image in them</li>
              <li>Photos you uploaded that never became a chat</li>
              <li>Your Personal usage and history</li>
              <li>Your sign in, and your plan with it</li>
            </ul>
            <p className="text-body text-ink-muted">Prompts you sent in teams stay with those teams. This can&apos;t be undone.</p>
          </div>
          <TextField
            label={`Type ${CONFIRM_WORD} to confirm`}
            placeholder={`Type ${CONFIRM_WORD} to confirm`}
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            disabled={pending}
          />
          {message ? (
            <p role="alert" className="text-sm text-ink">
              {message}
            </p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-3">
            <Button onClick={close} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" icon={Trash2} loading={pending} disabled={!confirmed}>
              Delete my account
            </Button>
          </div>
        </form>
      </Dialog>
    </Panel>
  );
}
