import { healthResponseSchema } from '@bike-parking/contracts';
import { queryOptions } from '@tanstack/react-query';
import { fetchApi } from './api';

export function healthQueryOptions(baseUrl: string) {
  return queryOptions({
    queryKey: ['health', baseUrl],
    queryFn: ({ signal }) => fetchApi(baseUrl, '/health', healthResponseSchema, { signal }),
  });
}

export * from './api';
export * from './parking';
export * from './submissions';
export * from './reports';
export * from './moderation';
export * from './leaderboard';
