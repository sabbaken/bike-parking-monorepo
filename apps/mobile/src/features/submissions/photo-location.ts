import { distanceMeters, submissionLimits, type Coordinates, type PositionMeasurement } from '@bike-parking/contracts';
import * as Location from 'expo-location';
import { measurePosition, requestLocation } from '../../lib/location';

// `off` is the location switch of the whole device, `denied` is the permission of the app.
export type PhotoLocation =
  | { status: 'ok'; position: PositionMeasurement }
  | { status: 'far'; distance: number }
  | { status: 'off' | 'denied' | 'failed' };

/** Whether the user is close enough to the parking to take its photo. */
export async function checkPhotoLocation(parking: () => Promise<Coordinates>, askPermission: boolean): Promise<PhotoLocation> {
  try {
    if (!(await Location.hasServicesEnabledAsync())) return { status: 'off' };
    const granted = askPermission
      ? await requestLocation()
      : (await Location.getForegroundPermissionsAsync()).granted;
    if (!granted) return { status: 'denied' };
    const [coordinates, position] = await Promise.all([parking(), measurePosition()]);
    const distance = distanceMeters(coordinates, position);
    return distance > submissionLimits.photoRadiusMeters ? { status: 'far', distance } : { status: 'ok', position };
  } catch {
    return { status: 'failed' };
  }
}
