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
