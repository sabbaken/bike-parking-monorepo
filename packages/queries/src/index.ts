import { healthResponseSchema } from '@bike-parking/contracts';
import { queryOptions } from '@tanstack/react-query';

export function healthQueryOptions(baseUrl: string) {
  return queryOptions({
    queryKey: ['health', baseUrl],
    queryFn: async ({ signal }) => {
      const response = await fetch(new URL('/health', baseUrl), { signal });
      if (!response.ok) {
        throw new Error(`Health check failed (${response.status})`);
      }
      return healthResponseSchema.parse(await response.json());
    },
  });
}
