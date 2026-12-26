import {
  createParkingSchema,
  positionError,
  submissionError,
  submissionLimits,
  type Coordinates,
  type OwnParking,
} from '@bike-parking/contracts';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request } from 'express';
import { DataSource, type EntityManager } from 'typeorm';
import { MediaStorageService } from '../media/media-storage.service';
import { processPhoto } from '../media/photo-processing';
import { readParkingUpload } from './parking-multipart';

interface OwnRow {
  id: string;
  number: number;
  status: OwnParking['status'];
  latitude: number;
  longitude: number;
  created_at: Date;
  photos: OwnParking['photos'];
}

interface UploadAttempt {
  id: string;
  spot_id: string | null;
}

const ownSelect = `
  SELECT s.id, s.number, s.status, ST_Y(s.location) AS latitude, ST_X(s.location) AS longitude,
    s.created_at,
    coalesce((SELECT json_agg(json_build_object('id', p.id, 'status', p.status) ORDER BY p.created_at, p.id)
      FROM parking_photos p WHERE p.spot_id = s.id), '[]'::json) AS photos
  FROM parking_spots s`;

function photoKeys(attempt: string, index: number) {
  const prefix = `submissions/${attempt}/${index}`;
  return { full: `${prefix}.jpg`, thumbnail: `${prefix}-thumb.jpg` };
}

function ownParking({
  latitude,
  longitude,
  created_at,
  ...data
}: OwnRow): OwnParking {
  return {
    ...data,
    coordinates: { latitude, longitude },
    createdAt: created_at.toISOString(),
  };
}

@Injectable()
export class ParkingSubmissionsService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(ParkingSubmissionsService.name);
  private running = 0;
  private cleaning = false;
  private cleanupTimer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly db: DataSource,
    private readonly storage: MediaStorageService,
  ) {}

  onModuleInit() {
    this.cleanupTimer = setInterval(() => void this.cleanup(), 60_000).unref();
  }

  onModuleDestroy() {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
  }

  async nearby(coordinates: Coordinates, manager = this.db.manager) {
    const rows: {
      id: string;
      number: number;
      latitude: number;
      longitude: number;
      distance: number;
    }[] = await manager.query(
      `WITH target AS (SELECT ST_SetSRID(ST_Point($1, $2), 4326)::geography AS point)
         SELECT id, number, ST_Y(location) AS latitude, ST_X(location) AS longitude,
           ST_Distance(location::geography, point) AS distance
         FROM parking_spots, target
         WHERE status = 'published' AND ST_DWithin(location::geography, point, $3)
         ORDER BY distance, number LIMIT 10`,
      [
        coordinates.longitude,
        coordinates.latitude,
        submissionLimits.duplicateRadiusMeters,
      ],
    );
    return {
      spots: rows.map(({ latitude, longitude, distance, ...spot }) => ({
        ...spot,
        coordinates: { latitude, longitude },
        distanceMeters: distance,
      })),
    };
  }

  async list(authorId: string, before?: string) {
    const rows: OwnRow[] = await this.db.query(
      ownSelect +
        ` WHERE s.author_id = $1 AND ($2::uuid IS NULL OR (s.created_at, s.id) <
        (SELECT cursor.created_at, cursor.id FROM parking_spots cursor WHERE cursor.id = $2 AND cursor.author_id = $1))
        ORDER BY s.created_at DESC, s.id DESC LIMIT 50`,
      [authorId, before ?? null],
    );
    return { spots: rows.map(ownParking) };
  }

  private async recordedSpot(
    authorId: string,
    spotId: string,
    manager = this.db.manager,
  ) {
    const [row]: OwnRow[] = await manager.query(
      ownSelect + ' WHERE s.author_id = $1 AND s.id = $2',
      [authorId, spotId],
    );
    if (!row) throw new ConflictException({ code: submissionError.inProgress });
    return ownParking(row);
  }

  private async requireActiveAccount(manager: EntityManager, authorId: string) {
    const [active]: { id: string }[] = await manager.query(
      `SELECT id FROM "user" WHERE id = $1 AND status = 'active' FOR SHARE`,
      [authorId],
    );
    if (!active)
      throw new ForbiddenException({ code: submissionError.accountInactive });
  }

  private async reserve(authorId: string, key: string): Promise<UploadAttempt> {
    return this.db.transaction(async (manager) => {
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [authorId],
      );
      await this.requireActiveAccount(manager, authorId);
      const [existing]: UploadAttempt[] = await manager.query(
        `SELECT id, spot_id FROM parking_upload_attempts
         WHERE author_id = $1 AND idempotency_key = $2 AND state IN ('uploading', 'submitted')`,
        [authorId, key],
      );
      if (existing?.spot_id) return existing;
      if (existing)
        throw new ConflictException({ code: submissionError.inProgress });

      const [stats]: { recent: number; daily: number; concurrent: number }[] =
        await manager.query(
          `SELECT count(*) FILTER (WHERE created_at >= now() - interval '1 minute')::int AS recent,
          count(*)::int AS daily, count(*) FILTER (WHERE state = 'uploading')::int AS concurrent
         FROM parking_upload_attempts WHERE author_id = $1 AND created_at >= now() - interval '1 day'`,
          [authorId],
        );
      if (stats.recent >= 4 || stats.daily >= 30 || stats.concurrent >= 1) {
        throw new HttpException(
          { code: submissionError.rateLimited },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      const [attempt]: UploadAttempt[] = await manager.query(
        'INSERT INTO parking_upload_attempts (author_id, idempotency_key) VALUES ($1, $2) RETURNING id, spot_id',
        [authorId, key],
      );
      return attempt;
    });
  }

  async submit(authorId: string, key: string, request: Request) {
    const receivedAt = Date.now();
    const [existing]: UploadAttempt[] = await this.db.query(
      `SELECT id, spot_id FROM parking_upload_attempts
       WHERE author_id = $1 AND idempotency_key = $2 AND state = 'submitted'`,
      [authorId, key],
    );
    if (existing?.spot_id) {
      request.resume();
      return this.recordedSpot(authorId, existing.spot_id);
    }
    if (this.running >= 2)
      throw new ServiceUnavailableException({ code: submissionError.busy });

    this.running++;
    let attempt: UploadAttempt | undefined;
    try {
      attempt = await this.reserve(authorId, key);
      if (attempt.spot_id) {
        request.resume();
        return await this.recordedSpot(authorId, attempt.spot_id);
      }
      return await this.create(authorId, attempt.id, receivedAt, request);
    } catch (error) {
      if (attempt && !attempt.spot_id) {
        await this.db
          .query(
            `UPDATE parking_upload_attempts SET state = 'cleanup', cleanup_after = now() + interval '1 minute'
           WHERE id = $1 AND state = 'uploading'`,
            [attempt.id],
          )
          .catch(() =>
            this.logger.warn('Failed to schedule cleanup for a parking upload'),
          );
      }
      throw error;
    } finally {
      this.running--;
    }
  }

  private async create(
    authorId: string,
    attemptId: string,
    receivedAt: number,
    request: Request,
  ) {
    const { payload, photos } = await readParkingUpload(request);
    const parsed = createParkingSchema.safeParse(payload);
    if (!parsed.success)
      throw new BadRequestException({ code: submissionError.invalidInput });
    const { coordinates, position, allowDuplicate } = parsed.data;
    const validation = positionError(position, receivedAt);
    if (validation) throw new BadRequestException({ code: validation });

    const nearby = await this.nearby(coordinates);
    if (nearby.spots.length && !allowDuplicate) {
      throw new ConflictException({ code: submissionError.duplicate });
    }
    const reason = position.mocked
      ? 'mocked_position'
      : nearby.spots.length
        ? 'possible_duplicate'
        : 'new_submission';

    const keys: ReturnType<typeof photoKeys>[] = [];
    for (const [index, photo] of photos.entries()) {
      const processed = await processPhoto(photo);
      const key = photoKeys(attemptId, index);
      try {
        await this.storage.putPrivate(key.full, processed.full);
        await this.storage.putPrivate(key.thumbnail, processed.thumbnail);
      } catch {
        throw new ServiceUnavailableException({
          code: submissionError.storageUnavailable,
        });
      }
      keys.push(key);
    }
    return this.db.transaction(async (manager) => {
      await this.requireActiveAccount(manager, authorId);
      const [upload]: { id: string }[] = await manager.query(
        `SELECT id FROM parking_upload_attempts
         WHERE id = $1 AND state = 'uploading' AND cleanup_after > now() FOR UPDATE`,
        [attemptId],
      );
      if (!upload)
        throw new ConflictException({ code: submissionError.inProgress });
      const [{ id }]: { id: string }[] = await manager.query(
        `INSERT INTO parking_spots (author_id, location, moderation_reason, submitted_position, submitted_accuracy)
         VALUES ($1, ST_SetSRID(ST_Point($2, $3), 4326), $4, ST_SetSRID(ST_Point($5, $6), 4326), $7) RETURNING id`,
        [
          authorId,
          coordinates.longitude,
          coordinates.latitude,
          reason,
          position.longitude,
          position.latitude,
          position.accuracy,
        ],
      );
      for (const { full, thumbnail } of keys) {
        await manager.query(
          `INSERT INTO parking_photos (spot_id, author_id, private_key, private_thumbnail_key) VALUES ($1,$2,$3,$4)`,
          [id, authorId, full, thumbnail],
        );
      }
      await manager.query(
        "UPDATE parking_upload_attempts SET state = 'submitted', spot_id = $2 WHERE id = $1",
        [attemptId, id],
      );
      return this.recordedSpot(authorId, id, manager);
    });
  }

  private async cleanup() {
    if (this.cleaning) return;
    this.cleaning = true;
    try {
      for (let count = 0; count < 10; count++) {
        const cleaned = await this.db.transaction(async (manager) => {
          const [attempt]: { id: string }[] = await manager.query(
            `SELECT id FROM parking_upload_attempts WHERE state IN ('uploading', 'cleanup')
             AND cleanup_after <= now() ORDER BY cleanup_after LIMIT 1 FOR UPDATE SKIP LOCKED`,
          );
          if (!attempt) return false;
          const keys = Array.from(
            { length: submissionLimits.photos },
            (_, index) => {
              const key = photoKeys(attempt.id, index);
              return [key.full, key.thumbnail];
            },
          ).flat();
          try {
            await this.storage.deletePrivate(keys);
            await manager.query(
              "UPDATE parking_upload_attempts SET state = 'cleaned' WHERE id = $1",
              [attempt.id],
            );
          } catch {
            await manager.query(
              `UPDATE parking_upload_attempts SET cleanup_after = now() + interval '5 minutes',
               state = 'cleanup' WHERE id = $1`,
              [attempt.id],
            );
            this.logger.warn('Failed to clean up parking upload files');
          }
          return true;
        });
        if (!cleaned) break;
      }
      await this.db.query(
        "DELETE FROM parking_upload_attempts WHERE state = 'cleaned' AND created_at < now() - interval '1 day'",
      );
    } catch {
      this.logger.warn('Parking upload cleanup unavailable');
    } finally {
      this.cleaning = false;
    }
  }
}
