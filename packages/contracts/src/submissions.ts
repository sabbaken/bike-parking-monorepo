import { z } from 'zod';
import { coordinatesSchema, type Coordinates } from './coordinates';
import { photoStatusSchema, spotStatusSchema } from './parking';

export const submissionLimits = {
  positionAgeMs: 60_000,
  clockSkewMs: 5_000,
  // With a worse accuracy the author has to place the marker by hand.
  accuracyMeters: 50,
  duplicateRadiusMeters: 35,
  // How far from an existing parking its photo can be taken.
  photoRadiusMeters: 200,
  // Photos of one author on one parking, including the ones sent with a new parking.
  photos: 2,
  // Photos of all authors on one parking.
  spotPhotos: 3,
  photoBytes: 12 * 1024 * 1024,
  // Uploads of one author per calendar day in UTC. A new parking with its photos is one upload,
  // a photo added to an existing parking is one too. Failed attempts count.
  dailyUploads: 50,
  adminDailyUploads: 200,
} as const;

export const positionMeasurementSchema = coordinatesSchema.extend({
  measuredAt: z.number().int().positive(),
  accuracy: z.number().nonnegative(),
  mocked: z.boolean().optional(),
});
export type PositionMeasurement = z.infer<typeof positionMeasurementSchema>;

export const createParkingSchema = z.object({
  coordinates: coordinatesSchema,
  position: positionMeasurementSchema,
  allowDuplicate: z.boolean().default(false),
  // Skips the moderation. Only for administrators.
  publish: z.boolean().default(false),
});
export type CreateParking = z.input<typeof createParkingSchema>;

// Older versions of the app send a photo without a payload or without a position.
export const addPhotoSchema = z.object({
  // Where the author was when they took the photo.
  position: positionMeasurementSchema.optional(),
  // Skips the moderation. Only for administrators.
  publish: z.boolean().default(false),
}).default({ publish: false });
export type AddPhoto = z.input<typeof addPhotoSchema>;

export const submissionError = {
  invalidInput: 'INVALID_INPUT',
  accountInactive: 'ACCOUNT_INACTIVE',
  stalePosition: 'POSITION_STALE',
  duplicate: 'NEARBY_PARKING',
  photoRequired: 'PHOTO_REQUIRED',
  tooManyPhotos: 'TOO_MANY_PHOTOS',
  photoLimit: 'PHOTO_LIMIT_REACHED',
  tooFar: 'PHOTO_TOO_FAR',
  uploadTooLarge: 'UPLOAD_TOO_LARGE',
  uploadTimedOut: 'UPLOAD_TIMED_OUT',
  invalidPhoto: 'PHOTO_INVALID',
  unsupportedPhoto: 'PHOTO_UNSUPPORTED',
  photoDimensions: 'PHOTO_DIMENSIONS',
  rateLimited: 'SUBMISSION_RATE_LIMITED',
  inProgress: 'SUBMISSION_IN_PROGRESS',
  busy: 'UPLOAD_BUSY',
  storageUnavailable: 'STORAGE_UNAVAILABLE',
} as const;

export function distanceMeters(a: Coordinates, b: Coordinates) {
  const rad = Math.PI / 180;
  const latitude = (b.latitude - a.latitude) * rad;
  const longitude = (b.longitude - a.longitude) * rad;
  const chord = Math.sin(latitude / 2) ** 2
    + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(longitude / 2) ** 2;
  return 12_742_017.6 * Math.asin(Math.sqrt(Math.min(1, chord)));
}

export function positionError(position: PositionMeasurement, at = Date.now()) {
  const age = at - position.measuredAt;
  if (age > submissionLimits.positionAgeMs || age < -submissionLimits.clockSkewMs) return submissionError.stalePosition;
}

export const nearbyParkingSchema = z.object({
  id: z.string().uuid(),
  number: z.number().int().positive(),
  coordinates: coordinatesSchema,
  distanceMeters: z.number().nonnegative(),
});
export const nearbyParkingResponseSchema = z.object({ spots: z.array(nearbyParkingSchema) });

// Whether the current user can send one more photo of the parking.
export const photoAccessSchema = z.object({ canAdd: z.boolean() });
export type PhotoAccess = z.infer<typeof photoAccessSchema>;

export const ownParkingSchema = z.object({
  id: z.string().uuid(),
  number: z.number().int().positive(),
  status: spotStatusSchema,
  coordinates: coordinatesSchema,
  createdAt: z.string().datetime(),
  photos: z.array(z.object({ id: z.string().uuid(), status: photoStatusSchema })),
});
export type OwnParking = z.infer<typeof ownParkingSchema>;
export const ownParkingResponseSchema = z.object({ spots: z.array(ownParkingSchema) });
