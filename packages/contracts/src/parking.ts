import { z } from 'zod';
import { coordinatesSchema } from './coordinates';

export const spotStatusSchema = z.enum(['pending', 'published', 'rejected', 'archived']);
export const photoStatusSchema = z.enum(['pending', 'approved', 'rejected', 'removed']);
export type SpotStatus = z.infer<typeof spotStatusSchema>;
export type PhotoStatus = z.infer<typeof photoStatusSchema>;

const longitude = z.coerce.number().min(-180).max(180);
const latitude = z.coerce.number().min(-90).max(90);
// In degrees per side. The app requests parkings from zoom 11, where even a tablet shows less than this.
const maxMapSpan = 2;
const viewportSchema = z.object({
  west: longitude,
  south: latitude,
  east: longitude,
  north: latitude,
  zoom: z.coerce.number().int().min(0).max(22),
});
const latitudeOrder = ({ south, north }: { south: number; north: number }) => south <= north;
export const mapViewportSchema = viewportSchema.refine(latitudeOrder, { message: 'Invalid latitude bounds' })
  .refine(({ west, south, east, north }) => {
    // The area crosses the 180th meridian when west is greater than east.
    const width = west <= east ? east - west : east - west + 360;
    return width <= maxMapSpan && north - south <= maxMapSpan;
  }, { message: 'Requested area is too large' });
export type MapViewport = z.infer<typeof mapViewportSchema>;

const parkingSummarySchema = z.object({
  id: z.string().uuid(),
  number: z.number().int().positive(),
  coordinates: coordinatesSchema,
});

export const mapMarkerSchema = z.discriminatedUnion('kind', [
  // Only the map tells whether there are published photos. A cluster has them if any of its parkings does.
  parkingSummarySchema.extend({ kind: z.literal('spot'), hasPhotos: z.boolean().optional() }),
  z.object({
    kind: z.literal('cluster'),
    id: z.string(),
    coordinates: coordinatesSchema,
    count: z.number().int().min(2),
    hasPhotos: z.boolean().optional(),
  }),
]);
export type MapMarker = z.infer<typeof mapMarkerSchema>;
export const mapResponseSchema = z.object({ markers: z.array(mapMarkerSchema) });

// Roughly 2–4 km across a phone screen. Below this zoom the map shows the parking density instead of parkings.
export const minParkingZoom = 13;

// Parking density: how many parkings there are in each cell of a grid, counted in advance about once a day.
export const densityViewportSchema = viewportSchema.extend({
  zoom: z.coerce.number().int().min(0).max(minParkingZoom - 1),
}).refine(latitudeOrder, { message: 'Invalid latitude bounds' });
export const densityCellSchema = z.object({
  id: z.string(),
  // The average position of the parkings in the cell.
  coordinates: coordinatesSchema,
  count: z.number().int().positive(),
  hasPhotos: z.boolean(),
});
export type DensityCell = z.infer<typeof densityCellSchema>;
export const densityResponseSchema = z.object({ cells: z.array(densityCellSchema) });

// How long the photo links from the API work, in seconds.
export const photoUrlLifetime = 3600;

// What to show while the photo is loading. The size is tiny, it only keeps the proportions of the photo.
export const photoPlaceholderSchema = z.object({
  blurhash: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});
export type PhotoPlaceholder = z.infer<typeof photoPlaceholderSchema>;

export const publicPhotoSchema = z.object({
  id: z.string().uuid(),
  url: z.string().url(),
  thumbnailUrl: z.string().url(),
  // Null for older photos. Missing in responses of older servers.
  placeholder: photoPlaceholderSchema.nullish(),
});
export const publicSpotSchema = parkingSummarySchema.extend({
  status: z.literal('published'),
  title: z.string().nullable(),
  address: z.string().nullable(),
  // Who put the parking on the map first. Missing in responses of older servers.
  source: z.enum(['osm', 'user']).optional(),
  photos: z.array(publicPhotoSchema),
});
export type PublicSpot = z.infer<typeof publicSpotSchema>;
