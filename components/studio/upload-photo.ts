import type { UploadTicket } from "@/lib/cloudinary/uploads";

/** Long enough for 10 MB on a slow phone, short enough that a stalled upload fails (invariant 10). */
const UPLOAD_TIMEOUT_MS = 120_000;

export type PhotoUpload = { done: Promise<void>; abort: () => void };

/**
 * Posts one file straight to Cloudinary with the fields the server signed. Uses XHR,
 * because fetch can't report upload progress. Resolves when Cloudinary stored it;
 * rejects on any refusal, network error or timeout. The browser keeps nothing from
 * the answer: at Generate the server asks Cloudinary itself.
 */
export function uploadPhoto(ticket: UploadTicket, file: File, onProgress: (percent: number) => void): PhotoUpload {
  const xhr = new XMLHttpRequest();
  const done = new Promise<void>((resolve, reject) => {
    const form = new FormData();
    for (const [name, value] of Object.entries(ticket.fields)) form.append(name, value);
    form.append("file", file);

    xhr.open("POST", ticket.uploadUrl);
    xhr.timeout = UPLOAD_TIMEOUT_MS;
    xhr.upload.onprogress = (event) => {
      // Stop at 99 until Cloudinary answers, so "100%" means stored.
      if (event.lengthComputable) onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
    };
    xhr.onload = () => (xhr.status === 200 ? resolve() : reject(new Error(`Cloudinary answered ${xhr.status}.`)));
    xhr.onerror = () => reject(new Error("The upload couldn't reach Cloudinary."));
    xhr.ontimeout = () => reject(new Error("The upload timed out."));
    xhr.onabort = () => reject(new DOMException("Upload cancelled.", "AbortError"));
    xhr.send(form);
  });
  return { done, abort: () => xhr.abort() };
}
