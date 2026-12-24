import { z } from 'zod';
import { coordinatesSchema } from './coordinates';

export const spotStatusSchema = z.enum(['pending', 'published', 'rejected', 'archived']);
export const photoStatusSchema = z.enum(['pending', 'approved', 'rejected', 'removed']);
export type SpotStatus = z.infer<typeof spotStatusSchema>;
export type PhotoStatus = z.infer<typeof photoStatusSchema>;

const longitude = z.coerce.number().min(-180).max(180);
const latitude = z.coerce.number().min(-90).max(90);
export const mapViewportSchema = z.object({
  west: longitude,
  south: latitude,
  east: longitude,
  north: latitude,
  zoom: z.coerce.number().int().min(0).max(22),
}).refine(({ south, north }) => south <= north, { message: 'Invalid latitude bounds' });
export type MapViewport = z.infer<typeof mapViewportSchema>;

const parkingSummarySchema = z.object({
  id: z.string().uuid(),
  number: z.number().int().positive(),
  coordinates: coordinatesSchema,
});

export const mapMarkerSchema = z.discriminatedUnion('kind', [
  parkingSummarySchema.extend({ kind: z.literal('spot') }),
  z.object({
    kind: z.literal('cluster'),
    id: z.string(),
    coordinates: coordinatesSchema,
    count: z.number().int().min(2),
  }),
]);
export type MapMarker = z.infer<typeof mapMarkerSchema>;
export const mapResponseSchema = z.object({ markers: z.array(mapMarkerSchema) });

export const publicPhotoSchema = z.object({
  id: z.string().uuid(),
  url: z.string().url(),
  thumbnailUrl: z.string().url(),
});
export const publicSpotSchema = parkingSummarySchema.extend({
  status: z.literal('published'),
  title: z.string().nullable(),
  address: z.string().nullable(),
  photos: z.array(publicPhotoSchema),
});
export type PublicSpot = z.infer<typeof publicSpotSchema>;
