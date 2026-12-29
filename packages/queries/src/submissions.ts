import {
  nearbyParkingResponseSchema,
  ownParkingResponseSchema,
  ownParkingSchema,
  photoAccessSchema,
  type Coordinates,
} from '@bike-parking/contracts';
import { infiniteQueryOptions, mutationOptions, queryOptions } from '@tanstack/react-query';
import { fetchApi, uploadApi, type UploadProgress } from './api';

const ownPageSize = 50;
type SessionHeaders = () => Promise<HeadersInit | undefined>;

export const submissionKeys = {
  mine: (baseUrl: string, userId: string) => ['parking', 'mine', baseUrl, userId] as const,
  photoAccess: (baseUrl: string, userId: string, id: string) =>
    ['parking', 'photo-access', baseUrl, userId, id] as const,
  nearby: (baseUrl: string, userId: string, coordinates: Coordinates | null) =>
    ['parking', 'nearby', baseUrl, userId, coordinates] as const,
};

export function myParkingQueryOptions(baseUrl: string, userId: string, sessionHeaders: SessionHeaders) {
  return infiniteQueryOptions({
    queryKey: submissionKeys.mine(baseUrl, userId),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) => {
      const cursor = pageParam ? `?before=${encodeURIComponent(pageParam)}` : '';
      return fetchApi(baseUrl, '/parking/mine' + cursor, ownParkingResponseSchema, {
        headers: await sessionHeaders(),
        signal,
      });
    },
    getNextPageParam: ({ spots }) => spots.length === ownPageSize ? spots.at(-1)?.id : undefined,
  });
}

export function nearbyParkingQueryOptions(
  baseUrl: string,
  userId: string,
  coordinates: Coordinates | null,
  sessionHeaders: SessionHeaders,
) {
  return queryOptions({
    queryKey: submissionKeys.nearby(baseUrl, userId, coordinates),
    enabled: coordinates !== null,
    queryFn: async ({ signal }) => {
      if (!coordinates) throw new Error('Coordinates are required');
      const params = new URLSearchParams({
        latitude: String(coordinates.latitude),
        longitude: String(coordinates.longitude),
      });
      return fetchApi(baseUrl, '/parking/nearby?' + params, nearbyParkingResponseSchema, {
        headers: await sessionHeaders(),
        signal,
      });
    },
  });
}

export function createParkingMutationOptions(baseUrl: string, sessionHeaders: SessionHeaders) {
  return mutationOptions({
    mutationFn: async ({ key, form, onProgress }: { key: string; form: FormData; onProgress?: UploadProgress }) => {
      const headers = new Headers(await sessionHeaders());
      headers.set('Idempotency-Key', key);
      return uploadApi(baseUrl, '/parking', ownParkingSchema, { headers, form, onProgress });
    },
  });
}

export function photoAccessQueryOptions(baseUrl: string, userId: string, id: string, sessionHeaders: SessionHeaders) {
  return queryOptions({
    queryKey: submissionKeys.photoAccess(baseUrl, userId, id),
    queryFn: async ({ signal }) => fetchApi(baseUrl, `/parking/${encodeURIComponent(id)}/photo-access`, photoAccessSchema, {
      headers: await sessionHeaders(),
      signal,
    }),
  });
}

export function addPhotoMutationOptions(baseUrl: string, sessionHeaders: SessionHeaders) {
  return mutationOptions({
    mutationFn: async ({ id, key, form }: { id: string; key: string; form: FormData }) => {
      const headers = new Headers(await sessionHeaders());
      headers.set('Idempotency-Key', key);
      return fetchApi(baseUrl, `/parking/${encodeURIComponent(id)}/photos`, photoAccessSchema, { method: 'POST', headers, body: form });
    },
  });
}
