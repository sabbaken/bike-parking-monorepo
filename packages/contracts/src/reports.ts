import { z } from 'zod';

export const reportLimits = {
  commentLength: 500,
  // Reports of one author in the last 24 hours.
  daily: 20,
} as const;

export const spotReportReasons = ['missing', 'private', 'wrong_location', 'not_parking', 'other'] as const;
export const photoReportReasons = ['wrong_place', 'inappropriate', 'personal', 'other'] as const;
export type ReportReason = (typeof spotReportReasons)[number] | (typeof photoReportReasons)[number];

export const reportStatusSchema = z.enum(['open', 'resolved']);
export type ReportStatus = z.infer<typeof reportStatusSchema>;

const comment = z.string().trim().max(reportLimits.commentLength).default('');
export const createReportSchema = z.union([
  // Without a photo the report is about the parking itself.
  z.object({ photoId: z.undefined().optional(), reason: z.enum(spotReportReasons), comment }),
  z.object({ photoId: z.string().uuid(), reason: z.enum(photoReportReasons), comment }),
]).refine(({ reason, comment }) => reason !== 'other' || comment !== '', { message: 'Describe the problem' });
export type CreateReport = z.output<typeof createReportSchema>;

export const reportResponseSchema = z.object({ id: z.string().uuid() });
