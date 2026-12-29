import {
  authorProfileSchema,
  moderationDecisionResponseSchema,
  moderationQueueSchema,
  moderationReviewSchema,
  moderationSummarySchema,
  type ModerationFilter,
  type ModerationQueueKind,
  type PhotoDecision,
  type SpotDecision,
  type UserStatus,
} from '@bike-parking/contracts';
import { infiniteQueryOptions, mutationOptions, queryOptions } from '@tanstack/react-query';
import { fetchApi } from './api';

type SessionHeaders = () => Promise<HeadersInit | undefined>;

export const moderationKeys = {
  all: ['moderation'] as const,
  queue: (baseUrl: string, userId: string, kind: ModerationQueueKind, filter: ModerationFilter, author?: string) =>
    ['moderation', 'queue', baseUrl, userId, kind, filter, author] as const,
  summary: (baseUrl: string, userId: string) => ['moderation', 'summary', baseUrl, userId] as const,
  author: (baseUrl: string, userId: string, id: string) =>
    ['moderation', 'author', baseUrl, userId, id] as const,
  review: (baseUrl: string, userId: string, id: string) =>
    ['moderation', 'review', baseUrl, userId, id] as const,
};

export function moderationQueueOptions(
  baseUrl: string, userId: string, kind: ModerationQueueKind, filter: ModerationFilter, sessionHeaders: SessionHeaders,
  author?: string,
) {
  return infiniteQueryOptions({
    queryKey: moderationKeys.queue(baseUrl, userId, kind, filter, author),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) => {
      const params = new URLSearchParams({ kind, filter });
      if (author) params.set('author', author);
      if (pageParam) params.set('before', pageParam);
      return fetchApi(baseUrl, '/moderation/queue?' + params, moderationQueueSchema, {
        headers: await sessionHeaders(),
        signal,
      });
    },
    getNextPageParam: ({ next }) => next ?? undefined,
    retry: false,
  });
}

export function moderationSummaryOptions(baseUrl: string, userId: string, sessionHeaders: SessionHeaders) {
  return queryOptions({
    queryKey: moderationKeys.summary(baseUrl, userId),
    queryFn: async ({ signal }) => fetchApi(baseUrl, '/moderation/summary', moderationSummarySchema, {
      headers: await sessionHeaders(),
      signal,
    }),
    // New submissions come from other people, so nothing in the app tells about them.
    refetchInterval: 60_000,
    retry: false,
  });
}

export function moderationReviewOptions(baseUrl: string, userId: string, id: string, sessionHeaders: SessionHeaders) {
  return queryOptions({
    queryKey: moderationKeys.review(baseUrl, userId, id),
    queryFn: async ({ signal }) => fetchApi(baseUrl, `/moderation/spot/${encodeURIComponent(id)}`, moderationReviewSchema, {
      headers: await sessionHeaders(),
      signal,
    }),
    retry: false,
  });
}

export function authorProfileOptions(baseUrl: string, userId: string, id: string, sessionHeaders: SessionHeaders) {
  return queryOptions({
    queryKey: moderationKeys.author(baseUrl, userId, id),
    queryFn: async ({ signal }) => fetchApi(baseUrl, `/moderation/user/${encodeURIComponent(id)}`, authorProfileSchema, {
      headers: await sessionHeaders(),
      signal,
    }),
    retry: false,
  });
}

export function userStatusMutationOptions(baseUrl: string, sessionHeaders: SessionHeaders) {
  return mutationOptions({
    mutationFn: async ({ id, status }: { id: string; status: UserStatus }) => {
      const headers = new Headers(await sessionHeaders());
      headers.set('Content-Type', 'application/json');
      return fetchApi(baseUrl, `/moderation/user/${encodeURIComponent(id)}/status`, authorProfileSchema, {
        method: 'POST',
        headers,
        body: JSON.stringify({ status }),
      });
    },
  });
}

type DecisionRequest =
  | { kind: 'spot'; id: string; decision: SpotDecision }
  | { kind: 'photo'; id: string; decision: PhotoDecision };

export function moderationDecisionOptions(baseUrl: string, sessionHeaders: SessionHeaders) {
  return mutationOptions({
    mutationFn: async ({ kind, id, decision }: DecisionRequest) => {
      const headers = new Headers(await sessionHeaders());
      headers.set('Content-Type', 'application/json');
      return fetchApi(baseUrl, `/moderation/${kind}/${encodeURIComponent(id)}/decision`, moderationDecisionResponseSchema, {
        method: 'POST',
        headers,
        body: JSON.stringify(decision),
      });
    },
  });
}

export function moderationImageUrl(baseUrl: string, id: string, variant: 'thumbnail' | 'full') {
  return new URL(`/moderation/photo/${encodeURIComponent(id)}/image?variant=${variant}`, baseUrl).toString();
}
