import { minParkingZoom, type Coordinates } from '@bike-parking/contracts';

// The grids of the map are in EPSG:3857 metres.
const earthRadius = 6_378_137;
export const maxLatitude = 85.051129;

// How many groups fit across a phone screen when the map is used to look around.
export const cityGroups = 2.5;
export const cellWidth = (zoom: number, groups = cityGroups) =>
  40_075_016.69 / 2 ** zoom / groups;

export const maxDensityZoom = minParkingZoom - 1;
// About longitude -30, the middle of the Atlantic: from 0 the border of the largest cells would run through Greenwich.
// It is a whole number of cells of the live map, so a cell of the last density zoom consists of exactly four of them.
export const densityOriginX = -1707 * cellWidth(minParkingZoom);

export function densityCellAt(
  { latitude, longitude }: Coordinates,
  zoom: number,
) {
  const width = cellWidth(zoom);
  const radians = Math.PI / 180;
  const clamped = Math.max(-maxLatitude, Math.min(maxLatitude, latitude));
  const x = earthRadius * longitude * radians;
  const y =
    earthRadius * Math.log(Math.tan(Math.PI / 4 + (clamped * radians) / 2));
  return {
    x: Math.floor((x - densityOriginX) / width),
    y: Math.floor(y / width),
  };
}
