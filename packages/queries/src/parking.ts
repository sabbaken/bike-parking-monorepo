import { densityResponseSchema, mapResponseSchema, minParkingZoom, photoUrlLifetime, publicSpotSchema } from '@bike-parking/contracts';
import type { MapMarker, MapViewport } from '@bike-parking/contracts';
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
  const west = Math.max(-180, Math.floor(viewport.west * scale) / scale);
  const east = Math.min(180, Math.ceil(viewport.east * scale) / scale);
  // Rounding can close the gap of an area that crosses the 180th meridian. Then it is the whole world.
  const wholeWorld = viewport.west > viewport.east && west <= east;
  return {
    zoom,
    west: wholeWorld ? -180 : west,
    south: Math.max(-90, Math.floor(viewport.south * scale) / scale),
    east: wholeWorld ? 180 : east,
    north: Math.min(90, Math.ceil(viewport.north * scale) / scale),
  };
}

async function fetchDensity(baseUrl: string, params: URLSearchParams, signal: AbortSignal): Promise<{ markers: MapMarker[] }> {
  const { cells } = await fetchApi(baseUrl, `/parking/density?${params}`, densityResponseSchema, { signal });
  return { markers: cells.map((cell) => ({ ...cell, kind: 'cluster' })) };
}

/** Parkings, or their density when the map is zoomed out. A density marker is a cluster that can have a count of 1. */
export function mapQueryOptions(baseUrl: string, viewport: MapViewport) {
  const normal = normalizeViewport(viewport);
  const params = new URLSearchParams(Object.entries(normal).map(([key, value]) => [key, String(value)]));
  const zoomedOut = normal.zoom < minParkingZoom;
  return queryOptions({
    queryKey: [...parkingKeys.map(baseUrl), normal],
    queryFn: ({ signal }) => zoomedOut
      ? fetchDensity(baseUrl, params, signal)
      : fetchApi(baseUrl, `/parking/map?${params}`, mapResponseSchema, { signal }),
    placeholderData: keepPreviousData,
    // The density is counted about once a day.
    staleTime: zoomedOut ? 600_000 : 30_000,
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
