import { cityLeaderboardSchema } from '@bike-parking/contracts';
import { queryOptions } from '@tanstack/react-query';
import { fetchApi } from './api';

// Without a country the leaderboard is global.
export function cityLeaderboardQueryOptions(baseUrl: string, country?: string) {
  const search = country ? `?${new URLSearchParams({ country })}` : '';
  return queryOptions({
    queryKey: ['leaderboard', 'cities', baseUrl, country ?? 'global'] as const,
    queryFn: ({ signal }) => fetchApi(baseUrl, `/leaderboard/cities${search}`, cityLeaderboardSchema, { signal }),
    // The server recalculates it once an hour.
    staleTime: 10 * 60_000,
  });
}
