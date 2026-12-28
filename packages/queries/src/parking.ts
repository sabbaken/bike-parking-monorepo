import { mapResponseSchema, photoUrlLifetime, publicSpotSchema } from '@bike-parking/contracts';
import type { MapViewport } from '@bike-parking/contracts';
import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { fetchApi } from './api';

export const parkingKeys = {
  all: ['parking'] as const,
  map: (baseUrl: string) => ['parking', 'map', baseUrl] as const,
  spot: (baseUrl: string, id: string) => ['parking', 'spot', baseUrl, id] as const,
};

export function normalizeViewport(viewport: MapViewport): MapViewport {
  const zoom = Math.min(22, Math.max(0, Math.floor(viewport.zoom)));
  const scale = 2 ** (zoom + 5) / 360;
  return {
    zoom,
    west: Math.max(-180, Math.floor(viewport.west * scale) / scale),
    south: Math.max(-90, Math.floor(viewport.south * scale) / scale),
    east: Math.min(180, Math.ceil(viewport.east * scale) / scale),
    north: Math.min(90, Math.ceil(viewport.north * scale) / scale),
  };
}

export function mapQueryOptions(baseUrl: string, viewport: MapViewport) {
  const normal = normalizeViewport(viewport);
  const params = new URLSearchParams(Object.entries(normal).map(([key, value]) => [key, String(value)]));
  return queryOptions({
    queryKey: [...parkingKeys.map(baseUrl), normal],
    queryFn: ({ signal }) => fetchApi(baseUrl, `/parking/map?${params}`, mapResponseSchema, { signal }),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

// Photo links in a response older than this have expired or are about to.
export const photoUrlStaleTime = (photoUrlLifetime - 300) * 1000;

export function spotQueryOptions(baseUrl: string, id: string) {
  return queryOptions({
    queryKey: parkingKeys.spot(baseUrl, id),
    queryFn: ({ signal }) => fetchApi(baseUrl, `/parking/${encodeURIComponent(id)}`, publicSpotSchema, { signal }),
  });
}
