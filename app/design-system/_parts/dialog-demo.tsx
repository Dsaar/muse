"use client";

import { PanelLeftOpen } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

export function DialogDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button icon={PanelLeftOpen} onClick={() => setOpen(true)} className="self-start">
        Open sheet
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Recent">
        <p className="text-sm text-ink-muted">A left sheet on the native dialog. Esc, the backdrop and Close all shut it.</p>
      </Dialog>
    </>
  );
}
