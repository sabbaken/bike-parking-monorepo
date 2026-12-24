import { z } from 'zod';
import { coordinatesSchema } from './coordinates';
import { photoStatusSchema, spotStatusSchema } from './parking';
import { nearbyParkingSchema } from './submissions';

export const moderationKindSchema = z.enum(['spot', 'photo']);
export type ModerationKind = z.infer<typeof moderationKindSchema>;
export const moderationFilterSchema = z.enum(['pending', 'all']);
export type ModerationFilter = z.infer<typeof moderationFilterSchema>;
export const moderationPageSize = 25;

const revision = z.number().int().nonnegative();
const decision = {
  reason: z.string().trim().min(2).max(500),
  expectedRevision: revision,
};
export const spotDecisionSchema = z.discriminatedUnion('action', [
  z.object({ ...decision, action: z.enum(['publish', 'reject', 'archive']) }),
  z.object({ ...decision, action: z.literal('edit_coordinates'), coordinates: coordinatesSchema }),
]);
export type SpotDecision = z.infer<typeof spotDecisionSchema>;
export const photoDecisionSchema = z.object({
  ...decision,
  action: z.enum(['approve', 'reject', 'hide']),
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
]);
export type ModerationQueueItem = z.infer<typeof moderationQueueItemSchema>;
export const moderationQueueSchema = z.object({
  items: z.array(moderationQueueItemSchema),
  next: z.string().uuid().nullable(),
});

const reviewPhotoSchema = z.object({
  id: z.string().uuid(),
  author: z.string().nullable(),
  status: photoStatusSchema,
  revision,
  hasPrivateImage: z.boolean(),
  public: z.boolean(),
});
export const moderationReviewSchema = z.object({
  spot: z.object({ ...summary, status: spotStatusSchema, revision }),
  photos: z.array(reviewPhotoSchema),
  nearby: z.array(nearbyParkingSchema),
  history: z.array(z.object({
    id: z.string().uuid(),
    moderator: z.string(),
    kind: moderationKindSchema,
    targetId: z.string().uuid(),
    action: z.string(),
    reason: z.string(),
    createdAt: z.string().datetime(),
  })),
});
export type ModerationReview = z.infer<typeof moderationReviewSchema>;
export const moderationDecisionResponseSchema = z.object({ revision });
