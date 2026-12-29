export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code?: string) {
    super(code ?? `HTTP ${status}`);
  }
}

export async function fetchApi<Output>(
  baseUrl: string,
  path: string,
  schema: { parse(input: unknown): Output },
  init: RequestInit = {},
): Promise<Output> {
  const response = await fetch(new URL(path, baseUrl), init);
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
    const request = new XMLHttpRequest();
    request.open('POST', new URL(path, baseUrl).toString());
    // The session cookie is among the headers. React Native would add the stored cookies to it.
    request.withCredentials = false;
    headers.forEach((value, name) => request.setRequestHeader(name, value));
    if (onProgress) {
      request.upload.onprogress = ({ loaded, total }) => {
        if (total > 0) onProgress(loaded, total);
      };
    }
    request.onerror = () => reject(new TypeError('Network request failed'));
    request.ontimeout = () => reject(new TypeError('Network request timed out'));
    request.onabort = () => reject(new TypeError('Network request aborted'));
    request.onload = () => {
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
