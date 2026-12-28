import type { Coordinates } from '@bike-parking/contracts';
import type { Log } from './progress';

export interface SourceParking {
  // Stable within the source: the next sync finds the same parking by it.
  externalId: string;
  coordinates: Coordinates;
  tags: Record<string, string>;
}

export interface ParkingProvider {
  source: string;
  regions: string[];
  // Must return every parking of the region or throw: parkings that are not returned count as gone.
  load(region: string, log: Log): Promise<SourceParking[]>;
}
