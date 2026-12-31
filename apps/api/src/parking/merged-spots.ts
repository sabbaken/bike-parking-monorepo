import { maxLatitude } from './density-grid';

// SQL expressions for spots merged by parking-sync/merge-spots.ts. Arguments are SQL too, never user input.

// The spot that is shown on the map for the given published one: itself or the one it is merged into.
export const shownSpotId = (spot: string) => `coalesce((
  SELECT shown.id FROM parking_spots shown
  WHERE shown.id = ${spot}.merged_into AND shown.status = 'published'
), ${spot}.id)`;

// All published spots behind the one shown on the map, including itself.
export const spotsShownAs = (id: string) => `(
  SELECT member.id FROM parking_spots member
  WHERE member.status = 'published' AND (member.id = ${id} OR member.merged_into = ${id})
)`;

// Whether the map shows the spot on its own.
export const isShownSpot = (spot: string) => `(${spot}.status = 'published'
  AND (${spot}.merged_into IS NULL OR ${shownSpotId(spot)} = ${spot}.id))`;

// The spots shown on the map that have published photos, their own or of the spots merged into them.
export const shownSpotsWithPhotos = `(
  SELECT ${shownSpotId('owner')} FROM parking_photos p JOIN parking_spots owner ON owner.id = p.spot_id
  WHERE owner.status = 'published' AND p.status = 'approved'
    AND p.public_key IS NOT NULL AND p.public_thumbnail_key IS NOT NULL
)`;

// The location in metres of the map projection, which has no poles.
export const projectedLocation = (
  spot: string,
) => `ST_Transform(ST_SetSRID(ST_MakePoint(
  ST_X(${spot}.location), greatest(-${maxLatitude}, least(${maxLatitude}, ST_Y(${spot}.location)))
), 4326), 3857)`;
