import { z } from 'zod';
import { coordinatesSchema } from './coordinates';
import { photoStatusSchema, spotStatusSchema } from './parking';
import { reportStatusSchema } from './reports';
import { nearbyParkingSchema } from './submissions';

export const moderationKindSchema = z.enum(['spot', 'photo']);
export type ModerationKind = z.infer<typeof moderationKindSchema>;
export const moderationQueueKindSchema = z.enum([...moderationKindSchema.options, 'report']);
export type ModerationQueueKind = z.infer<typeof moderationQueueKindSchema>;
export const moderationFilterSchema = z.enum(['pending', 'all']);
export type ModerationFilter = z.infer<typeof moderationFilterSchema>;
export const moderationPageSize = 25;

const revision = z.number().int().nonnegative();
const decision = {
  expectedRevision: revision,
};
export const spotDecisionSchema = z.discriminatedUnion('action', [
  z.object({ ...decision, action: z.enum(['publish', 'reject', 'archive', 'restore', 'reopen']) }),
  z.object({ ...decision, action: z.literal('edit_coordinates'), coordinates: coordinatesSchema }),
]);
export type SpotDecision = z.infer<typeof spotDecisionSchema>;
export const photoDecisionSchema = z.object({
  ...decision,
  action: z.enum(['approve', 'reject', 'hide', 'restore', 'reopen']),
});
export type PhotoDecision = z.infer<typeof photoDecisionSchema>;

const summary = {
  id: z.string().uuid(),
  spotId: z.string().uuid(),
  number: z.number().int().positive(),
  author: z.string().nullable(),
  reason: z.string(),
  coordinates: coordinatesSchema,
  createdAt: z.string().datetime(),
};
export const moderationQueueItemSchema = z.discriminatedUnion('kind', [
  z.object({ ...summary, kind: z.literal('spot'), status: spotStatusSchema }),
  z.object({ ...summary, kind: z.literal('photo'), status: photoStatusSchema }),
  // The author is the one who sent the report. Without a photo it is about the parking itself.
  z.object({ ...summary, kind: z.literal('report'), status: reportStatusSchema, photoId: z.string().uuid().nullable() }),
]);
export type ModerationQueueItem = z.infer<typeof moderationQueueItemSchema>;
export const moderationQueueSchema = z.object({
  items: z.array(moderationQueueItemSchema),
  next: z.string().uuid().nullable(),
});

// How many items of each kind wait for a decision.
export const moderationSummarySchema = z.object({
  spot: z.number().int().nonnegative(),
  photo: z.number().int().nonnegative(),
  report: z.number().int().nonnegative(),
});
export type ModerationSummary = z.infer<typeof moderationSummarySchema>;

const submittedPositionSchema = coordinatesSchema.extend({ accuracy: z.number().nonnegative() });
const reviewPhotoSchema = z.object({
  id: z.string().uuid(),
  author: z.string().nullable(),
  // Missing in responses of older servers.
  authorId: z.string().uuid().nullable().default(null),
  status: photoStatusSchema,
  revision,
  hasPrivateImage: z.boolean(),
  public: z.boolean(),
  // Where the author took the photo. Older photos and the ones sent with a new parking have no record.
  submittedPosition: submittedPositionSchema.nullable(),
});
export const moderationReviewSchema = z.object({
  spot: z.object({
    ...summary,
    status: spotStatusSchema,
    revision,
    authorId: z.string().uuid().nullable(),
    // Where the author put the parking, before any moderator moved it.
    originalCoordinates: coordinatesSchema,
    // Where the author was. Older spots have no record.
    submittedPosition: submittedPositionSchema.nullable(),
  }),
  photos: z.array(reviewPhotoSchema),
  nearby: z.array(nearbyParkingSchema),
  // Only the open ones. Missing in responses of older servers.
  reports: z.array(z.object({
    id: z.string().uuid(),
    photoId: z.string().uuid().nullable(),
    author: z.string(),
    reason: z.string(),
    comment: z.string(),
    createdAt: z.string().datetime(),
  })).default([]),
  history: z.array(z.object({
    id: z.string().uuid(),
    moderator: z.string(),
    // Empty after the account is deleted. Missing in responses of older servers.
    moderatorId: z.string().uuid().nullable().default(null),
    kind: moderationKindSchema,
    targetId: z.string().uuid(),
    action: z.string(),
    createdAt: z.string().datetime(),
  })),
});
export type ModerationReview = z.infer<typeof moderationReviewSchema>;

const contributionSchema = z.object({
  total: z.number().int().nonnegative(),
  pending: z.number().int().nonnegative(),
  // Published or approved now. An archived parking and a hidden photo don't count.
  accepted: z.number().int().nonnegative(),
});
export type Contribution = z.infer<typeof contributionSchema>;
export const userStatusSchema = z.enum(['active', 'blocked']);
export type UserStatus = z.infer<typeof userStatusSchema>;
export const userStatusRequestSchema = z.object({ status: userStatusSchema });
export const authorProfileSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  nickname: z.string(),
  image: z.string().nullable(),
  createdAt: z.string().datetime(),
  role: z.enum(['member', 'admin']),
  status: userStatusSchema,
  spots: contributionSchema,
  photos: contributionSchema,
});
export type AuthorProfile = z.infer<typeof authorProfileSchema>;
export const moderationDecisionResponseSchema = z.object({ revision });
