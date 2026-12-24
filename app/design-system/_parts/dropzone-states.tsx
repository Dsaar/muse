"use client";

import { DropzoneFile } from "@/components/ui/dropzone";

const sample = { name: "sneaker.jpg", url: "/studio-samples/product-sneaker.jpg" };

/** The chosen file while it uploads, once it's stored, and when the upload failed. */
export function DropzoneStates() {
  return (
    <>
      <DropzoneFile {...sample} status={{ state: "uploading", percent: 42 }} onRemove={() => {}} />
      <DropzoneFile {...sample} status={{ state: "ready" }} onRemove={() => {}} />
      <DropzoneFile {...sample} status={{ state: "error", message: "Upload failed. Try again." }} onRetry={() => {}} onRemove={() => {}} />
    </>
  );
}
