import { reportResponseSchema, type ReportReason } from '@bike-parking/contracts';
import { mutationOptions } from '@tanstack/react-query';
import { fetchApi } from './api';

type SessionHeaders = () => Promise<HeadersInit | undefined>;

interface ReportRequest {
  spotId: string;
  photoId?: string;
  reason: ReportReason;
  comment: string;
}

export function reportMutationOptions(baseUrl: string, sessionHeaders: SessionHeaders) {
  return mutationOptions({
    mutationFn: async ({ spotId, ...report }: ReportRequest) => {
      const headers = new Headers(await sessionHeaders());
      headers.set('Content-Type', 'application/json');
      return fetchApi(baseUrl, `/parking/${encodeURIComponent(spotId)}/reports`, reportResponseSchema, {
        method: 'POST',
        headers,
        body: JSON.stringify(report),
      });
    },
  });
}

export function resolveReportOptions(baseUrl: string, sessionHeaders: SessionHeaders) {
  return mutationOptions({
    mutationFn: async (id: string) => fetchApi(
      baseUrl, `/moderation/report/${encodeURIComponent(id)}/resolve`, reportResponseSchema,
      { method: 'POST', headers: await sessionHeaders() },
    ),
  });
}
