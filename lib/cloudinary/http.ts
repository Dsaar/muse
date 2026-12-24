import { cloudinaryConfig } from "./config";
import { signParams } from "./sign";

/*
 * Every call to Cloudinary's APIs, each with a timeout that really aborts (invariant 10).
 * GETs are safe to repeat, so they retry once on a network error or a 5xx. POSTs never
 * retry: a repeated start of a paid task bills again.
 */

const ADMIN_TIMEOUT_MS = 10_000;
const UPLOAD_API_TIMEOUT_MS = 15_000;

/** Cloudinary couldn't be reached or answered with a server error, even after the retry. */
export class CloudinaryUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "CloudinaryUnavailableError";
  }
}

export type ApiAnswer = { status: number; body: unknown };

function apiUrl(path: string) {
  return `https://api.cloudinary.com/v1_1/${cloudinaryConfig().cloudName}${path}`;
}

async function readJson(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

/** One Admin API GET with Basic auth. 4xx answers come back as they are; the caller decides. */
export async function adminGet(path: string): Promise<ApiAnswer> {
  const { apiKey, apiSecret } = cloudinaryConfig();
  const authorization = `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`;

  let lastProblem: unknown = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetch(apiUrl(path), {
        headers: { authorization },
        signal: AbortSignal.timeout(ADMIN_TIMEOUT_MS),
        cache: "no-store",
      });
      if (response.status < 500) return { status: response.status, body: await readJson(response) };
      lastProblem = `HTTP ${response.status}`;
    } catch (error) {
      lastProblem = error;
    }
  }
  throw new CloudinaryUnavailableError(`Cloudinary Admin API GET ${path} failed twice.`, { cause: lastProblem });
}

/**
 * One signed Upload API POST (upload, destroy). The params are signed here, so the
 * caller passes exactly the fields Cloudinary should see. Never retried.
 */
export async function uploadApiPost(path: string, params: Record<string, string>, file?: Blob, filename?: string): Promise<ApiAnswer> {
  const form = new FormData();
  for (const [name, value] of Object.entries(params)) form.append(name, value);
  form.append("api_key", cloudinaryConfig().apiKey);
  form.append("signature", signParams(params));
  if (file) form.append("file", file, filename);

  try {
    const response = await fetch(apiUrl(path), {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(UPLOAD_API_TIMEOUT_MS),
      cache: "no-store",
    });
    return { status: response.status, body: await readJson(response) };
  } catch (error) {
    throw new CloudinaryUnavailableError(`Cloudinary Upload API POST ${path} failed.`, { cause: error });
  }
}

export function unixSeconds(now: number = Date.now()): string {
  return String(Math.floor(now / 1000));
}
