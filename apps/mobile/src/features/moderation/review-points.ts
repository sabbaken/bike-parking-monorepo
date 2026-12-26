import { distanceMeters, type Coordinates, type ModerationReview } from '@bike-parking/contracts';
import type { MapPin } from '../map/native-map';
import type { MapRegion } from '../../state/store';

export const oldPlaceColor = '#6b7280';

export function meters(a: Coordinates, b: Coordinates) {
  const distance = distanceMeters(a, b);
  return distance < 1_000 ? `${Math.round(distance)} м` : `${(distance / 1_000).toFixed(1).replace('.', ',')} км`;
}

// The points that a moderator compares. Each has a line in the legend.
export function reviewPoints({ coordinates, originalCoordinates: original, submittedPosition: author }: ModerationReview['spot']) {
  const points: (MapPin & { detail?: string })[] = [];
  if (author) {
    points.push({
      id: 'author',
      coordinates: { latitude: author.latitude, longitude: author.longitude },
      label: 'А',
      title: 'Автор при отправке',
      color: '#c2410c',
      detail: `${meters(author, original)} до предложенного места, точность ±${Math.round(author.accuracy)} м`,
    });
  }
  if (distanceMeters(original, coordinates) >= 0.5) {
    points.push({
      id: 'original',
      coordinates: original,
      label: 'P',
      title: 'Изначальное место',
      color: oldPlaceColor,
      detail: `${meters(original, coordinates)} от текущего`,
    });
  }
  points.push({ id: 'current', coordinates, label: 'P', title: 'Место парковки', color: '#1d7a3e' });
  return points;
}

// Shows every point on a map that is about twice as wide as it is high.
export function regionOf(points: { coordinates: Coordinates }[]): MapRegion {
  const latitudes = points.map(({ coordinates }) => coordinates.latitude);
  const longitudes = points.map(({ coordinates }) => coordinates.longitude);
  const [south, north] = [Math.min(...latitudes), Math.max(...latitudes)];
  const [west, east] = [Math.min(...longitudes), Math.max(...longitudes)];
  const latitude = (south + north) / 2;
  const height = (north - south) / Math.cos(latitude * Math.PI / 180);
  const span = Math.max(east - west, height * 2) * 1.6;
  return {
    coordinates: { latitude, longitude: (west + east) / 2 },
    zoom: span ? Math.max(1, Math.min(17, Math.log2(360 / span))) : 17,
  };
}
