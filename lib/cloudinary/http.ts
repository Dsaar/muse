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
  const authorization = basicAuth();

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
 * One signed Upload API POST (upload, destroy, rename). The params are signed here, so
 * the caller passes exactly the fields Cloudinary should see. Never retried here.
 * An upload from a remote URL (params.file) can take longer: pass its own timeout.
 */
export async function uploadApiPost(
  path: string,
  params: Record<string, string>,
  file?: Blob | string,
  filename?: string,
  timeoutMs: number = UPLOAD_API_TIMEOUT_MS,
): Promise<ApiAnswer> {
  const form = new FormData();
  for (const [name, value] of Object.entries(params)) form.append(name, value);
  form.append("api_key", cloudinaryConfig().apiKey);
  form.append("signature", signParams(params));
  // The file is never signed (Cloudinary signs every field but file and api_key). A string is a remote URL.
  if (typeof file === "string") form.append("file", file);
  else if (file) form.append("file", file, filename);

  try {
    const response = await fetch(apiUrl(path), {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    return { status: response.status, body: await readJson(response) };
  } catch (error) {
    throw new CloudinaryUnavailableError(`Cloudinary Upload API POST ${path} failed.`, { cause: error });
  }
}

/** A delivery request's answer: the status and Cloudinary's X-Cld-Error header. The body is never read. */
export type DeliveryAnswer = { status: number; error: string | null };

/**
 * One GET of a delivery URL (res.cloudinary.com), with a timeout that really aborts.
 * Not retried here: the caller asks again on its next tick. The body is cancelled, since
 * only the status matters. Throws CloudinaryUnavailableError on a network error or timeout.
 */
export async function deliveryGet(url: string, timeoutMs: number): Promise<DeliveryAnswer> {
  try {
    const response = await fetch(url, {
      headers: { accept: "image/webp,image/png,image/jpeg,*/*;q=0.5" },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    await response.body?.cancel().catch(() => undefined);
    return { status: response.status, error: response.headers.get("x-cld-error") };
  } catch (error) {
    throw new CloudinaryUnavailableError(`Cloudinary delivery GET failed.`, { cause: error });
  }
}

function basicAuth() {
  const { apiKey, apiSecret } = cloudinaryConfig();
  return `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`;
}

/**
 * One Image Generation API call (https://api.cloudinary.com/v2/generate/<cloud>/...),
 * JSON with Basic auth. GETs (task checks) retry once on a network error or a 5xx.
 * POSTs (starts) are never retried, because each start bills again (invariant 10), and
 * a POST that can't be read throws CloudinaryUnavailableError: the start is unknown.
 */
export async function generateApi(method: "GET" | "POST", path: string, body?: unknown, timeoutMs = 20_000): Promise<ApiAnswer> {
  const url = `https://api.cloudinary.com/v2/generate/${cloudinaryConfig().cloudName}${path}`;
  const attempts = method === "GET" ? 2 : 1;
  let lastProblem: unknown = null;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, {
        method,
        headers: { authorization: basicAuth(), "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
      if (response.status < 500) return { status: response.status, body: await readJson(response) };
      lastProblem = `HTTP ${response.status}`;
    } catch (error) {
      lastProblem = error;
    }
  }
  throw new CloudinaryUnavailableError(`Cloudinary Image Generation ${method} ${path} failed.`, { cause: lastProblem });
}

/**
 * One Analyze API POST (https://api.cloudinary.com/v2/analysis/<cloud>/analyze/...), the
 * home of AI Vision. JSON with Basic auth, sync. Never retried: each call spends add-on
 * tokens, and a read is optional, so a lost answer just means no read (plan 07).
 */
export async function analysisApi(path: string, body: unknown, timeoutMs: number): Promise<ApiAnswer> {
  const url = `https://api.cloudinary.com/v2/analysis/${cloudinaryConfig().cloudName}${path}`;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { authorization: basicAuth(), "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (response.status >= 500) throw new Error(`HTTP ${response.status}`);
    return { status: response.status, body: await readJson(response) };
  } catch (error) {
    throw new CloudinaryUnavailableError(`Cloudinary Analyze POST ${path} failed.`, { cause: error });
  }
}

/** One Admin API POST or PUT with a form body (scripts only: upload presets). Never retried. */
export async function adminWrite(method: "POST" | "PUT", path: string, params: Record<string, string>): Promise<ApiAnswer> {
  try {
    const response = await fetch(apiUrl(path), {
      method,
      headers: { authorization: basicAuth() },
      body: new URLSearchParams(params),
      signal: AbortSignal.timeout(ADMIN_TIMEOUT_MS),
      cache: "no-store",
    });
    return { status: response.status, body: await readJson(response) };
  } catch (error) {
    throw new CloudinaryUnavailableError(`Cloudinary Admin API ${method} ${path} failed.`, { cause: error });
  }
}

export function unixSeconds(now: number = Date.now()): string {
  return String(Math.floor(now / 1000));
}
