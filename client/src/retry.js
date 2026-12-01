// A busy answer (429 from nginx, 503 from the app) is asked again, at most twice.
export const RETRIES = 2;
export const BUSY = [429, 503];

// The server's Retry-After when it gives one (up to 5 s), else 1 s then 2 s; the random half second
// stops a whole room that was turned away together from coming back together.
export function retryWait(attempt, retryAfter, random = Math.random()) {
  const said = Number(retryAfter);
  const base = retryAfter && said >= 0 ? Math.min(said, 5) * 1000 : 1000 * 2 ** attempt;
  return Math.round(base + random * 500);
}

export const shouldRetry = (status, attempt) => BUSY.includes(status) && attempt < RETRIES;

// Waits, unless the request is given up first.
export function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason); return; }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
  });
}
