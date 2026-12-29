import { setTimeout as delay } from 'node:timers/promises';
import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  leaderboardSize,
  type CityLeaderboard,
  type Coordinates,
  type LeaderboardCity,
  type LocalizedName,
} from '@bike-parking/contracts';
import { DataSource } from 'typeorm';
import { shownSpotId } from '../parking/merged-spots';
import { findCity, GeoapifyError } from './geoapify';

interface RankedRow {
  id: string;
  name: LocalizedName;
  country_code: string;
  country_name: LocalizedName;
  count: number;
  global_rank: number;
  global_position: number;
  country_rank: number;
  country_position: number;
}

interface SpotRow extends Coordinates {
  id: string;
  location: string;
}

interface Cache {
  updatedAt: string;
  global: LeaderboardCity[];
  countries: Map<string, LeaderboardCity[]>;
}

const updateInterval = 60 * 60_000;
// The free plan gives 3,000 requests a day and 5 a second. 24 runs take 2,400, the rest is for restarts.
const requestsPerRun = 100;
const requestInterval = 250;

// Spots on the map that have photos, as in ParkingService.map().
const shownWithPhotos = `(
  SELECT DISTINCT ${shownSpotId('owner')} AS id
  FROM parking_photos p JOIN parking_spots owner ON owner.id = p.spot_id
  WHERE owner.status = 'published' AND p.status = 'approved'
    AND p.public_key IS NOT NULL AND p.public_thumbnail_key IS NOT NULL
)`;

@Injectable()
export class LeaderboardService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LeaderboardService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private stopped = false;
  private cache?: Cache;
  private computing?: Promise<Cache>;

  constructor(private readonly db: DataSource) {}

  onModuleInit() {
    if (!process.env.GEOAPIFY_API_KEY)
      this.logger.warn(
        'GEOAPIFY_API_KEY is not set: cities of new parkings are not looked up',
      );
    this.timer = setInterval(() => void this.run(), updateInterval).unref();
    void this.run();
  }

  onModuleDestroy() {
    this.stopped = true;
    clearInterval(this.timer);
  }

  async cities(country?: string): Promise<CityLeaderboard> {
    // Empty only until the first computation, or after it failed.
    const { updatedAt, global, countries } =
      this.cache ?? (await this.compute());
    return {
      updatedAt,
      cities: country ? (countries.get(country) ?? []) : global,
    };
  }

  private async run() {
    if (this.running) return;
    this.running = true;
    try {
      await this.compute().catch(() =>
        this.logger.warn('City leaderboard could not be computed'),
      );
      const apiKey = process.env.GEOAPIFY_API_KEY;
      if (apiKey && (await this.geocode(apiKey))) await this.compute();
    } catch {
      this.logger.warn('City leaderboard update failed');
    } finally {
      this.running = false;
    }
  }

  private compute() {
    this.computing ??= this.load().finally(() => {
      this.computing = undefined;
    });
    return this.computing;
  }

  private async load(): Promise<Cache> {
    const rows: RankedRow[] = await this.db.query(
      `WITH counts AS (
         SELECT found.city_id, count(*)::int AS count
         FROM ${shownWithPhotos} shown
         JOIN parking_spots s ON s.id = shown.id
         JOIN parking_spot_cities found ON found.spot_id = s.id AND found.location = s.location
         WHERE found.city_id IS NOT NULL
         GROUP BY found.city_id
       ),
       ranked AS (
         SELECT c.id, c.names AS name, c.country_code, c.country_names AS country_name, counts.count,
           (rank() OVER (ORDER BY count DESC))::int AS global_rank,
           (row_number() OVER (ORDER BY count DESC, c.names->>'en', c.id))::int AS global_position,
           (rank() OVER (PARTITION BY c.country_code ORDER BY count DESC))::int AS country_rank,
           (row_number() OVER (PARTITION BY c.country_code ORDER BY count DESC, c.names->>'en', c.id))::int
             AS country_position
         FROM counts JOIN cities c ON c.id = counts.city_id
       )
       SELECT * FROM ranked WHERE global_position <= $1 OR country_position <= $1
       ORDER BY global_position`,
      [leaderboardSize],
    );
    const global: LeaderboardCity[] = [];
    const countries = new Map<string, LeaderboardCity[]>();
    for (const row of rows) {
      const city = {
        id: row.id,
        name: row.name,
        countryCode: row.country_code,
        countryName: row.country_name,
        count: row.count,
      };
      if (row.global_position <= leaderboardSize)
        global.push({ ...city, rank: row.global_rank });
      if (row.country_position <= leaderboardSize) {
        const cities = countries.get(row.country_code) ?? [];
        cities.push({ ...city, rank: row.country_rank });
        countries.set(row.country_code, cities);
      }
    }
    this.cache = { updatedAt: new Date().toISOString(), global, countries };
    return this.cache;
  }

  // Returns whether any city was saved.
  private async geocode(apiKey: string) {
    const spots: SpotRow[] = await this.db.query(
      `SELECT s.id, s.location::text AS location, ST_Y(s.location) AS latitude, ST_X(s.location) AS longitude
       FROM ${shownWithPhotos} shown
       JOIN parking_spots s ON s.id = shown.id
       LEFT JOIN parking_spot_cities found ON found.spot_id = s.id AND found.location = s.location
       WHERE found.spot_id IS NULL
       ORDER BY s.number LIMIT $1`,
      [requestsPerRun],
    );
    let requests = 0;
    let changed = false;
    const find = async (spot: SpotRow, language: 'en' | 'ru') => {
      requests += 1;
      await delay(requestInterval);
      return findCity(spot, language, apiKey);
    };
    for (const spot of spots) {
      // A new city takes two requests.
      if (this.stopped || requests + 2 > requestsPerRun) break;
      try {
        const city = await find(spot, 'en');
        let cityId: string | null = null;
        if (city) {
          const [known]: { id: string }[] = await this.db.query(
            `SELECT id FROM cities WHERE provider = 'geoapify' AND provider_id = $1`,
            [city.providerId],
          );
          cityId = known?.id ?? null;
          if (!cityId) {
            const russian = await find(spot, 'ru');
            const [created]: { id: string }[] = await this.db.query(
              `INSERT INTO cities (provider, provider_id, country_code, names, country_names)
               VALUES ('geoapify', $1, $2, $3, $4)
               ON CONFLICT (provider, provider_id) DO UPDATE SET names = excluded.names
               RETURNING id`,
              [
                city.providerId,
                city.countryCode,
                { en: city.name, ...(russian && { ru: russian.name }) },
                {
                  en: city.countryName,
                  ...(russian && { ru: russian.countryName }),
                },
              ],
            );
            cityId = created.id;
          }
        }
        await this.db.query(
          `INSERT INTO parking_spot_cities (spot_id, location, city_id) VALUES ($1, $2::geometry, $3)
           ON CONFLICT (spot_id) DO UPDATE
           SET location = excluded.location, city_id = excluded.city_id, updated_at = now()`,
          [spot.id, spot.location, cityId],
        );
        changed = true;
      } catch (error) {
        const status = error instanceof GeoapifyError ? error.status : null;
        this.logger.warn(
          `City of parking ${spot.id} was not found out${status ? `: Geoapify answered ${status}` : ''}`,
        );
        if (error instanceof GeoapifyError && error.stopsRun) break;
      }
    }
    return changed;
  }
}
