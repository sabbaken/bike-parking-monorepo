import type { MapViewport } from '@bike-parking/contracts';
import type { MapRegion } from '../../state/store';
import type { CameraChange } from './native-map';

export const startRegion: MapRegion = {
  coordinates: { latitude: 52.2297, longitude: 21.0122 },
  zoom: 13,
};

export function viewportForRegion(region: MapRegion): MapViewport {
  const delta = 360 / 2 ** region.zoom;
  return toViewport({ ...region, latitudeDelta: delta, longitudeDelta: delta })!;
}

const wrapLongitude = (value: number) => ((value + 180) % 360 + 360) % 360 - 180;
export function toViewport(event: CameraChange): MapViewport | undefined {
  const { latitude, longitude } = event.coordinates;
  if (latitude === undefined || longitude === undefined || !Number.isFinite(event.zoom)) return;
  const width = Math.min(360, event.longitudeDelta);
  const height = Math.min(180, event.latitudeDelta);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;
  return {
    west: width === 360 ? -180 : wrapLongitude(longitude - width / 2),
    east: width === 360 ? 180 : wrapLongitude(longitude + width / 2),
    south: Math.max(-90, latitude - height / 2),
    north: Math.min(90, latitude + height / 2),
    zoom: Math.min(22, Math.max(0, Math.floor(event.zoom))),
  };
}
