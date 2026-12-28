import { distanceMeters, type Coordinates, type ModerationReview } from '@bike-parking/contracts';
import { i18n } from '@bike-parking/i18n';
import type { MapPin } from '../map/native-map';
import type { MapRegion } from '../../state/store';

export const oldPlaceColor = '#6b7280';

export function formatDistance(distance: number) {
  return distance < 1_000
    ? i18n.t('common.meters', { value: Math.round(distance) })
    : i18n.t('common.kilometers', { value: distance / 1_000 });
}

export function meters(a: Coordinates, b: Coordinates) {
  return formatDistance(distanceMeters(a, b));
}

// The points that a moderator compares. Each has a line in the legend.
export function reviewPoints({ spot, photos }: Pick<ModerationReview, 'spot' | 'photos'>, focusedPhoto?: string) {
  const { coordinates, originalCoordinates: original, submittedPosition: author } = spot;
  const points: (MapPin & { detail?: string })[] = [];
  if (author) {
    points.push({
      id: 'author',
      coordinates: { latitude: author.latitude, longitude: author.longitude },
      label: i18n.t('moderation.points.authorPin'),
      title: i18n.t('moderation.points.author'),
      color: '#c2410c',
      detail: i18n.t('moderation.points.authorDetail', { distance: meters(author, original), accuracy: Math.round(author.accuracy) }),
    });
  }
  if (distanceMeters(original, coordinates) >= 0.5) {
    points.push({
      id: 'original',
      coordinates: original,
      label: 'P',
      title: i18n.t('moderation.points.original'),
      color: oldPlaceColor,
      detail: i18n.t('moderation.points.originalDetail', { distance: meters(original, coordinates) }),
    });
  }
  // Photos with a decision would only clutter the map, unless the moderator has opened one of them.
  photos.forEach(({ id, status, submittedPosition: position }, index) => {
    if (!position || (status !== 'pending' && id !== focusedPhoto)) return;
    points.push({
      id,
      coordinates: { latitude: position.latitude, longitude: position.longitude },
      label: String(index + 1),
      title: i18n.t('moderation.points.photo', { number: index + 1 }),
      color: '#7c3aed',
      detail: i18n.t('moderation.points.photoDetail', { distance: meters(position, coordinates), accuracy: Math.round(position.accuracy) }),
    });
  });
  points.push({ id: 'current', coordinates, label: 'P', title: i18n.t('moderation.points.current'), color: '#1d7a3e' });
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
