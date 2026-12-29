// The counterpart of data/supabase/HttpTransport.kt.

/**
 * Failure of a request for votes or reports. `kind` is what the user can do about it: "OFFLINE",
 * "AUTH" (not signed in), "SERVER" or "SESSION_ENDED" (the vote belongs to an anonymous user whose
 * session has ended, so it can't be deleted any more).
 */
export class RequestError extends Error {
  constructor(kind, message = kind, options = undefined) {
    super(message, options);
    this.name = "RequestError";
    this.kind = kind;
  }
}

/** Returns `send(method, url, headers, body)`, which resolves to { code, body } whatever the status is. */
export function createHttp({ timeoutMs = 15_000, cache = "no-store", fetch = (...request) => globalThis.fetch(...request) } = {}) {
  return async (method, url, headers, body) => {
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), timeoutMs);
    try {
      const response = await fetch(url, { method, headers, body, cache, credentials: "omit", signal: timeout.signal });
      return { code: response.status, body: await response.text() };
    } catch (cause) {
      throw new RequestError("OFFLINE", String(cause), { cause });
    } finally {
      clearTimeout(timer);
    }
  };
}
