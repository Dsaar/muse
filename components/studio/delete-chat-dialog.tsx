"use client";

import { Trash2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteChat } from "@/app/studio/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

type DeleteChatDialogProps = { chatId: string; title: string; open: boolean; onClose: () => void };

/**
 * Confirms deleting one chat (plan 13). The chat is hidden at once for the whole workspace;
 * its images are removed right after. Deleting the open chat goes back to /studio.
 */
export function DeleteChatDialog({ chatId, title, open, onClose }: DeleteChatDialogProps) {
  const router = useRouter();
  const params = useParams<{ chatId?: string }>();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function close() {
    if (pending) return;
    setError(null);
    onClose();
  }

  function confirm() {
    startTransition(async () => {
      const result = await deleteChat({ chatId });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onClose();
      if (params.chatId === chatId) router.push("/studio");
    });
  }

  return (
    <Dialog open={open} onClose={close} title="Delete chat" side="center">
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <p className="font-display text-h2 font-bold">Delete &ldquo;{title}&rdquo;?</p>
          <p className="text-body text-ink-muted">Its images are removed for everyone in this workspace. Generations already used don&apos;t come back.</p>
        </div>
        {error ? (
          <p role="alert" className="text-sm text-ink">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-3">
          <Button onClick={close} disabled={pending}>
            Cancel
          </Button>
          <Button variant="primary" icon={Trash2} loading={pending} onClick={confirm}>
            Delete chat
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
