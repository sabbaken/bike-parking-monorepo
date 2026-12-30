export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code?: string) {
    super(code ?? `HTTP ${status}`);
  }
}

const requestTimeout = 15_000;

/** Starts and ends of requests to the API. A start without an end means that the request hangs. */
export type RequestEvent = { id: number; method: string; path: string } & (
  { event: 'request' } | { event: 'response'; ms: number; status?: number; error?: string }
);

let logRequest: ((event: RequestEvent) => void) | undefined;
let lastRequestId = 0;

export function setRequestLogger(logger: (event: RequestEvent) => void) {
  logRequest = logger;
}

function startLog(method: string, url: URL) {
  // The query is left out: it contains coordinates.
  const request = { id: ++lastRequestId, method, path: url.pathname };
  const startedAt = Date.now();
  logRequest?.({ ...request, event: 'request' });
  return (result: { status?: number; error?: unknown }) => logRequest?.({
    ...request,
    event: 'response',
    ms: Date.now() - startedAt,
    status: result.status,
    error: result.error === undefined ? undefined : String(result.error),
  });
}

/** `fetch` that fails instead of waiting forever: on iOS it has no timeout, and a dead connection stops every request. */
export async function apiFetch(input: string | URL | Request, init: RequestInit = {}): Promise<Response> {
  const request = typeof input === 'string' || input instanceof URL ? undefined : input;
  const finish = startLog(init.method ?? request?.method ?? 'GET', new URL(request?.url ?? String(input)));
  const caller = init.signal ?? request?.signal;
  const controller = new AbortController();
  const cancel = () => controller.abort(caller?.reason);
  if (caller?.aborted) cancel();
  else caller?.addEventListener('abort', cancel, { once: true });
  let timedOut = false;
  // Photos may take long to upload. The timer isn't cleared after the headers, because the body can hang too.
  const timer = init.body instanceof FormData ? undefined : setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, requestTimeout);
  try {
    const response = await fetch(input, { ...init, signal: controller.signal });
    finish({ status: response.status });
    return response;
  } catch (cause) {
    clearTimeout(timer);
    caller?.removeEventListener('abort', cancel);
    const error = timedOut ? new TypeError('Network request timed out') : cause;
    finish({ error: caller?.aborted ? 'cancelled' : error });
    throw error;
  }
}

export async function fetchApi<Output>(
  baseUrl: string,
  path: string,
  schema: { parse(input: unknown): Output },
  init: RequestInit = {},
): Promise<Output> {
  const response = await apiFetch(new URL(path, baseUrl), init);
  if (!response.ok) {
    const body = await response.json().catch(() => undefined) as { code?: string } | undefined;
    throw new ApiError(response.status, body?.code);
  }
  return schema.parse(await response.json());
}

export type UploadProgress = (sentBytes: number, totalBytes: number) => void;

/** Sends a form like `fetchApi`, but reports the progress, which `fetch` can't do. */
export function uploadApi<Output>(
  baseUrl: string,
  path: string,
  schema: { parse(input: unknown): Output },
  { headers, form, onProgress }: { headers: Headers; form: FormData; onProgress?: UploadProgress },
): Promise<Output> {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const finish = startLog('POST', url);
    const fail = (message: string) => {
      finish({ error: message });
      reject(new TypeError(message));
    };
    const request = new XMLHttpRequest();
    request.open('POST', url.toString());
    // The session cookie is among the headers. React Native would add the stored cookies to it.
    request.withCredentials = false;
    headers.forEach((value, name) => request.setRequestHeader(name, value));
    if (onProgress) {
      request.upload.onprogress = ({ loaded, total }) => {
        if (total > 0) onProgress(loaded, total);
      };
    }
    request.onerror = () => fail('Network request failed');
    request.ontimeout = () => fail('Network request timed out');
    request.onabort = () => fail('Network request aborted');
    request.onload = () => {
      finish({ status: request.status });
      let body: unknown;
      try {
        body = JSON.parse(request.responseText);
      } catch {
        // An error may come from a proxy without JSON. The schema rejects a successful response.
      }
      if (request.status < 200 || request.status >= 300) {
        reject(new ApiError(request.status, (body as { code?: string } | undefined)?.code));
        return;
      }
      try {
        resolve(schema.parse(body));
      } catch (error) {
        reject(error);
      }
    };
    request.send(form);
  });
}
