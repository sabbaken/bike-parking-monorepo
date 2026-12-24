import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  Coordinates,
  MapMarker,
  MapViewport,
  PublicSpot,
} from '@bike-parking/contracts';
import { DataSource } from 'typeorm';

interface MapRow extends Coordinates {
  id: string;
  number: number;
  cell_x: string;
  cell_y: string;
  count: number;
}

interface SpotRow extends Coordinates {
  id: string;
  number: number;
  title: string | null;
  address: string | null;
  photos: { id: string; key: string; thumbnailKey: string }[];
}

@Injectable()
export class ParkingService {
  constructor(private readonly db: DataSource) {}

  async map({
    west,
    south,
    east,
    north,
    zoom,
  }: MapViewport): Promise<{ markers: MapMarker[] }> {
    const cellWidth = 40_075_016.69 / 2 ** (zoom + 2);
    const rows: MapRow[] = await this.db.query(
      `WITH visible AS MATERIALIZED (
         SELECT id, number, location,
           ST_Transform(ST_SetSRID(ST_MakePoint(
             ST_X(location), greatest(-85.051129, least(85.051129, ST_Y(location)))
           ), 4326), 3857) AS projected
         FROM parking_spots WHERE status = 'published' AND (
           ($1::double precision <= $3::double precision AND location && ST_MakeEnvelope($1,$2,$3,$4,4326))
           OR ($1 > $3 AND (location && ST_MakeEnvelope($1,$2,180,$4,4326)
                            OR location && ST_MakeEnvelope(-180,$2,$3,$4,4326)))
         )
       ),
       cells AS (
         SELECT *, floor(ST_X(projected) / $5) AS cell_x, floor(ST_Y(projected) / $5) AS cell_y
         FROM visible
       )
       SELECT min(id::text) AS id, min(number) AS number,
         cell_x::text, cell_y::text, count(*)::int AS count,
         avg(ST_Y(location)) AS latitude, avg(ST_X(location)) AS longitude
       FROM cells
       GROUP BY cell_x, cell_y, CASE WHEN $6::int >= 17 THEN id END
       ORDER BY count(*) DESC, min(number)
       LIMIT 1500`,
      [west, south, east, north, cellWidth, zoom],
    );
    return {
      markers: rows.map(
        ({ latitude, longitude, cell_x, cell_y, count, number, id }) => {
          const coordinates = { latitude, longitude };
          if (count === 1) return { kind: 'spot', id, number, coordinates };
          return {
            kind: 'cluster',
            id: `${zoom}:${cell_x}:${cell_y}`,
            count,
            coordinates,
          };
        },
      ),
    };
  }

  async spot(id: string): Promise<PublicSpot> {
    const [spot]: SpotRow[] = await this.db.query(
      `SELECT s.id, s.number, s.title, s.address,
         ST_Y(s.location) AS latitude, ST_X(s.location) AS longitude,
         coalesce((
           SELECT json_agg(json_build_object(
             'id', p.id, 'key', p.public_key, 'thumbnailKey', p.public_thumbnail_key
           ) ORDER BY p.created_at, p.id)
           FROM parking_photos p
           WHERE p.spot_id = s.id AND p.status = 'approved'
             AND p.public_key IS NOT NULL AND p.public_thumbnail_key IS NOT NULL
         ), '[]'::json) AS photos
       FROM parking_spots s WHERE s.id = $1 AND s.status = 'published'`,
      [id],
    );
    if (!spot) throw new NotFoundException({ code: 'NOT_FOUND' });
    const baseUrl = process.env.S3_PUBLIC_BASE_URL?.replace(/\/+$/, '');
    const { latitude, longitude, photos, ...summary } = spot;
    const mediaUrl = (key: string) =>
      baseUrl + '/' + key.split('/').map(encodeURIComponent).join('/');
    return {
      ...summary,
      coordinates: { latitude, longitude },
      status: 'published',
      photos: baseUrl
        ? photos.map(({ id, key, thumbnailKey }) => ({
            id,
            url: mediaUrl(key),
            thumbnailUrl: mediaUrl(thumbnailKey),
          }))
        : [],
    };
  }
}
