import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  StreamableFile,
} from '@nestjs/common';
import type {
  Coordinates,
  DensityCell,
  MapMarker,
  MapViewport,
  PhotoPlaceholder,
  PublicSpot,
} from '@bike-parking/contracts';
import { DataSource } from 'typeorm';
import { MediaStorageService } from '../media/media-storage.service';
import { publicPhotoUrl } from '../media/public-media-url';
import { cellWidth, cityGroups, densityCellAt } from './density-grid';
import {
  isShownSpot,
  projectedLocation,
  shownSpotId,
  shownSpotsWithPhotos,
  spotsShownAs,
} from './merged-spots';

interface MapRow extends Coordinates {
  id: string;
  number: number;
  cell_x: string;
  cell_y: string;
  count: number;
  has_photos: boolean;
}

interface DensityRow extends Coordinates {
  cell_x: number;
  cell_y: number;
  count: number;
  has_photos: boolean;
}

interface SpotRow extends Coordinates {
  id: string;
  number: number;
  title: string | null;
  address: string | null;
  source: 'osm' | 'user';
  photos: {
    id: string;
    key: string;
    thumbnailKey: string;
    placeholder: PhotoPlaceholder | null;
  }[];
}

// From this zoom, about 200–500 m across a phone screen, every parking is shown separately, even if markers overlap:
// otherwise parkings on the corners of one crossroad merge and their places can't be seen.
const ungroupedZoom = 16;
// How many groups fit across a phone screen. Below the district zoom the map is used to look around,
// so groups are much sparser there and don't cover it.
const districtZoom = 14;
const districtGroups = 4;

@Injectable()
export class ParkingService {
  constructor(
    private readonly db: DataSource,
    private readonly storage: MediaStorageService,
  ) {}

  async map({
    west,
    south,
    east,
    north,
    zoom,
  }: MapViewport): Promise<{ markers: MapMarker[] }> {
    const groups = zoom >= districtZoom ? districtGroups : cityGroups;
    const rows: MapRow[] = await this.db.query(
      `WITH visible AS MATERIALIZED (
         SELECT id, number, location,
           ${projectedLocation('s')} AS projected
         FROM parking_spots s WHERE ${isShownSpot('s')} AND (
           ($1::double precision <= $3::double precision AND location && ST_MakeEnvelope($1,$2,$3,$4,4326))
           OR ($1 > $3 AND (location && ST_MakeEnvelope($1,$2,180,$4,4326)
                            OR location && ST_MakeEnvelope(-180,$2,$3,$4,4326)))
         )
       ),
       cells AS (
         SELECT *, floor(ST_X(projected) / $5) AS cell_x, floor(ST_Y(projected) / $5) AS cell_y,
           id IN ${shownSpotsWithPhotos} AS has_photos
         FROM visible
       )
       SELECT min(id::text) AS id, min(number) AS number,
         cell_x::text, cell_y::text, count(*)::int AS count, bool_or(has_photos) AS has_photos,
         avg(ST_Y(location)) AS latitude, avg(ST_X(location)) AS longitude
       FROM cells
       GROUP BY cell_x, cell_y, CASE WHEN $6::int >= $7::int THEN id END
       ORDER BY count(*) DESC, min(number)
       LIMIT 1500`,
      [west, south, east, north, cellWidth(zoom, groups), zoom, ungroupedZoom],
    );
    return {
      markers: rows.map(
        ({
          latitude,
          longitude,
          cell_x,
          cell_y,
          count,
          number,
          id,
          has_photos: hasPhotos,
        }) => {
          const coordinates = { latitude, longitude };
          if (count === 1)
            return {
              kind: 'spot',
              id,
              number,
              coordinates,
              hasPhotos,
            };
          return {
            kind: 'cluster',
            id: `${zoom}:${cell_x}:${cell_y}`,
            count,
            coordinates,
            hasPhotos,
          };
        },
      ),
    };
  }

  async density({
    west,
    south,
    east,
    north,
    zoom,
  }: MapViewport): Promise<{ cells: DensityCell[] }> {
    const min = densityCellAt({ latitude: south, longitude: west }, zoom);
    const max = densityCellAt({ latitude: north, longitude: east }, zoom);
    // The area crosses the 180th meridian when west is greater than east.
    const columns =
      west <= east
        ? 'cell_x BETWEEN $2 AND $3'
        : '(cell_x >= $2 OR cell_x <= $3)';
    const rows: DensityRow[] = await this.db.query(
      `SELECT cell_x, cell_y, count, has_photos, latitude, longitude
       FROM parking_density_cells
       WHERE zoom = $1 AND ${columns} AND cell_y BETWEEN $4 AND $5
       ORDER BY count DESC, cell_x, cell_y
       LIMIT 1500`,
      [zoom, min.x, max.x, min.y, max.y],
    );
    return {
      cells: rows.map(
        ({ cell_x, cell_y, count, has_photos, latitude, longitude }) => ({
          id: `density:${zoom}:${cell_x}:${cell_y}`,
          coordinates: { latitude, longitude },
          count,
          hasPhotos: has_photos,
        }),
      ),
    };
  }

  async spot(id: string): Promise<PublicSpot> {
    const [spot]: SpotRow[] = await this.db.query(
      `SELECT s.id, s.number, s.title, s.address,
         CASE WHEN s.moderation_reason = 'import' THEN 'osm' ELSE 'user' END AS source,
         ST_Y(s.location) AS latitude, ST_X(s.location) AS longitude,
         coalesce((
           SELECT json_agg(json_build_object(
             'id', p.id, 'key', p.public_key, 'thumbnailKey', p.public_thumbnail_key,
             'placeholder', p.placeholder
           ) ORDER BY p.created_at, p.id)
           FROM parking_photos p
           WHERE p.spot_id IN ${spotsShownAs('s.id')} AND p.status = 'approved'
             AND p.public_key IS NOT NULL AND p.public_thumbnail_key IS NOT NULL
         ), '[]'::json) AS photos
       FROM parking_spots requested JOIN parking_spots s ON s.id = ${shownSpotId('requested')}
       WHERE requested.id = $1 AND requested.status = 'published'`,
      [id],
    );
    if (!spot) throw new NotFoundException({ code: 'NOT_FOUND' });
    const { latitude, longitude, photos, ...summary } = spot;
    return {
      ...summary,
      coordinates: { latitude, longitude },
      status: 'published',
      photos: photos.map(({ id, key, thumbnailKey, placeholder }) => ({
        id,
        url: publicPhotoUrl(id, 'full', key),
        thumbnailUrl: publicPhotoUrl(id, 'thumbnail', thumbnailKey),
        placeholder,
      })),
    };
  }

  // Open to everyone, so it finds only the photos that the parking screen shows.
  async photo(id: string, thumbnail: boolean) {
    const [row]: { key: string }[] = await this.db.query(
      `SELECT CASE WHEN $2 THEN p.public_thumbnail_key ELSE p.public_key END AS key
       FROM parking_photos p JOIN parking_spots s ON s.id = p.spot_id
       WHERE p.id = $1 AND p.status = 'approved' AND s.status = 'published'
         AND p.public_key IS NOT NULL AND p.public_thumbnail_key IS NOT NULL`,
      [id, thumbnail],
    );
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND' });
    try {
      return new StreamableFile(await this.storage.readPublic(row.key), {
        type: 'image/jpeg',
      });
    } catch (error) {
      if ((error as { name?: string })?.name === 'NoSuchKey') {
        throw new NotFoundException({ code: 'NOT_FOUND' });
      }
      throw new ServiceUnavailableException({ code: 'STORAGE_UNAVAILABLE' });
    }
  }
}
