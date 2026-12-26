import type { MapMarker, MapViewport } from '@bike-parking/contracts';
import { Dimensions, Platform } from 'react-native';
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

// The zoom that makes the map show the same region when it is passed back to the camera.
// expo-maps turns a zoom into a square of degrees and MapKit fits that square on the screen, while the reported zoom
// describes the visible width alone. Far north the height is the tighter side, so the reported zoom is smaller than the given one.
export function cameraZoom({ zoom, latitudeDelta, longitudeDelta }: CameraChange) {
  return Platform.OS === 'ios' ? Math.log2(360 / Math.min(latitudeDelta, longitudeDelta)) : zoom;
}

// A marker is a circle up to 50 points wide. Parkings slightly outside the screen are requested too,
// so that a marker doesn't disappear while a part of it is still visible.
const markerMargin = 32;

// Markers closer to each other than a full-size circle would overlap.
const crowdedDistance = 44;

export function crowdedMarkers(markers: MapMarker[], { west, east }: MapViewport) {
  const crowded = new Set<string>();
  const pointsPerDegree = (Dimensions.get('window').width + 2 * markerMargin) / (west <= east ? east - west : east - west + 360);
  const sorted = [...markers].sort((a, b) => a.coordinates.longitude - b.coordinates.longitude);
  sorted.forEach((marker, index) => {
    const { latitude, longitude } = marker.coordinates;
    const latitudeScale = pointsPerDegree / Math.cos(latitude * Math.PI / 180);
    for (let next = index + 1; next < sorted.length; next++) {
      const other = sorted[next];
      const x = (other.coordinates.longitude - longitude) * pointsPerDegree;
      if (x >= crowdedDistance) break;
      if (Math.hypot(x, (other.coordinates.latitude - latitude) * latitudeScale) >= crowdedDistance) continue;
      crowded.add(marker.id);
      crowded.add(other.id);
    }
  });
  return crowded;
}

const wrapLongitude = (value: number) => ((value + 180) % 360 + 360) % 360 - 180;
export function toViewport(event: CameraChange): MapViewport | undefined {
  const { latitude, longitude } = event.coordinates;
  if (latitude === undefined || longitude === undefined || !Number.isFinite(event.zoom)) return;
  const screen = Dimensions.get('window');
  const width = Math.min(360, event.longitudeDelta * (1 + 2 * markerMargin / screen.width));
  const height = Math.min(180, event.latitudeDelta * (1 + 2 * markerMargin / screen.height));
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;
  return {
    west: width === 360 ? -180 : wrapLongitude(longitude - width / 2),
    east: width === 360 ? 180 : wrapLongitude(longitude + width / 2),
    south: Math.max(-90, latitude - height / 2),
    north: Math.min(90, latitude + height / 2),
    // MapKit reports 12.9999998 for 13.
    zoom: Math.min(22, Math.max(0, Math.floor(event.zoom + 0.001))),
  };
}
