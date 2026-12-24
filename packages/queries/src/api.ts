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
