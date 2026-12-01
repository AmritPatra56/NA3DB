import { crashReport } from "./crash.js";
import { shouldRetry, retryWait, pause } from "./retry.js";

export async function getJSON(path, signal) {
  let res = await fetch(path, { signal });
  for (let attempt = 0; shouldRetry(res.status, attempt); attempt++) {
    await pause(retryWait(attempt, res.headers.get("Retry-After")), signal);
    res = await fetch(path, { signal });
  }
  const body = await res.json().catch(() => null);
  // Aborted while the body was read.
  signal?.throwIfAborted();
  if (!res.ok) {
    const error = new Error(body?.error ?? `${res.status} from ${path}`);
    error.status = res.status;
    throw error;
  }
  return body;
}

export function errorHeading(error) {
  if (error.status === 404) return "Page not found";
  if (error.status === 503) return "Temporarily unavailable";
  return "Something went wrong";
}

export function failureOf(error, address) {
  return { heading: errorHeading(error), message: error.status === 404 ? `There is nothing at ${address}.` : error.message };
}

// Fire and forget: a page that has just broken must not break again on this.
const reported = new WeakSet();
export function reportCrash(error, where) {
  if (error && typeof error === "object") {
    if (reported.has(error)) return;
    reported.add(error);
  }
  fetch("/api/client_error", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(crashReport(error, where)),
    keepalive: true,
  }).catch(() => {});
}
