import {
  moderationPageSize,
  type Coordinates,
  type ModerationFilter,
  type ModerationQueueKind,
  type ModerationQueueItem,
  type ModerationReview,
  type ModerationSummary,
} from '@bike-parking/contracts';
import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  StreamableFile,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { MediaStorageService } from '../media/media-storage.service';
import { ParkingSubmissionsService } from '../parking/parking-submissions.service';

interface QueueRow extends Coordinates {
  id: string;
  spot_id: string;
  number: number;
  author: string | null;
  reason: string;
  status: ModerationQueueItem['status'];
  created_at: Date;
  revision: number;
  // Only in reports.
  photo_id?: string | null;
}

const queueColumns = `s.id AS spot_id, s.number,
  ST_Y(s.location) AS latitude, ST_X(s.location) AS longitude, u.nickname AS author`;

// Tens of thousands of imported spots would bury the submissions. Those with a decision are still listed.
const spotIsListed = `(s.moderation_reason <> 'import'
  OR EXISTS (SELECT 1 FROM moderation_actions a WHERE a.spot_id = s.id))`;

const photoIsPending = `(p.status = 'pending' AND s.status IN ('pending', 'published'))`;

// A report needs no attention once its target is off the map, whoever took it off.
const reportIsOpen = `(r.resolved_at IS NULL AND s.status = 'published'
  AND (r.photo_id IS NULL OR p.status = 'approved'))`;

const reportQueue = `SELECT r.id, r.photo_id, r.reason, r.created_at,
    CASE WHEN ${reportIsOpen} THEN 'open' ELSE 'resolved' END AS status, ${queueColumns}
  FROM parking_reports r JOIN parking_spots s ON s.id = r.spot_id
  LEFT JOIN parking_photos p ON p.id = r.photo_id
  JOIN "user" u ON u.id = r.author_id
  WHERE ($1::boolean OR ${reportIsOpen}) AND s.status <> 'deleted'
    AND ($2::uuid IS NULL OR (r.created_at, r.id) <
      (SELECT c.created_at, c.id FROM parking_reports c WHERE c.id = $2))
    AND ($4::uuid IS NULL OR r.author_id = $4)
  ORDER BY r.created_at DESC, r.id DESC LIMIT $3`;

function toQueueItem({
  spot_id,
  latitude,
  longitude,
  created_at,
  id,
  number,
  author,
  reason,
  status,
}: QueueRow) {
  return {
    id,
    number,
    author,
    reason,
    status,
    spotId: spot_id,
    coordinates: { latitude, longitude },
    createdAt: created_at.toISOString(),
  };
}

@Injectable()
export class ModerationReadService {
  constructor(
    private readonly db: DataSource,
    private readonly storage: MediaStorageService,
    private readonly submissions: ParkingSubmissionsService,
  ) {}

  async queue(
    kind: ModerationQueueKind,
    filter: ModerationFilter,
    before: string | null,
    author: string | null,
  ) {
    const query =
      kind === 'report'
        ? reportQueue
        : kind === 'spot'
          ? `SELECT s.id, s.status, s.created_at, s.moderation_revision AS revision, s.moderation_reason AS reason, ${queueColumns}
         FROM parking_spots s LEFT JOIN "user" u ON u.id = s.author_id
         WHERE ($1::boolean OR s.status = 'pending') AND s.status <> 'deleted'
           AND ${spotIsListed}
           AND ($2::uuid IS NULL OR (s.created_at, s.id) <
           (SELECT c.created_at, c.id FROM parking_spots c WHERE c.id = $2))
           AND ($4::uuid IS NULL OR s.author_id = $4)
         ORDER BY s.created_at DESC, s.id DESC LIMIT $3`
          : `SELECT p.id, p.status, p.created_at, p.moderation_revision AS revision,
           -- Photos sent together with the parking have the same timestamp.
           CASE WHEN p.created_at > s.created_at THEN 'additional_photo' ELSE s.moderation_reason END AS reason, ${queueColumns}
         FROM parking_photos p JOIN parking_spots s ON s.id = p.spot_id
         LEFT JOIN "user" u ON u.id = p.author_id
         WHERE ($1::boolean OR ${photoIsPending})
         AND p.status <> 'deleted'
         AND ($2::uuid IS NULL OR (p.created_at, p.id) <
           (SELECT c.created_at, c.id FROM parking_photos c WHERE c.id = $2))
           AND ($4::uuid IS NULL OR p.author_id = $4)
         ORDER BY p.created_at DESC, p.id DESC LIMIT $3`;
    const rows: QueueRow[] = await this.db.query(query, [
      filter === 'all',
      before,
      moderationPageSize + 1,
      author,
    ]);
    return {
      items: rows.slice(0, moderationPageSize).map((row) => ({
        kind,
        ...toQueueItem(row),
        ...(kind === 'report' ? { photoId: row.photo_id } : {}),
      })),
      next:
        rows.length > moderationPageSize
          ? rows[moderationPageSize - 1].id
          : null,
    };
  }

  // The same items as in the pending queues.
  async summary(): Promise<ModerationSummary> {
    const [counts]: ModerationSummary[] = await this.db.query(
      `SELECT
         (SELECT count(*)::int FROM parking_spots s
          WHERE s.status = 'pending' AND ${spotIsListed}) AS spot,
         (SELECT count(*)::int FROM parking_photos p JOIN parking_spots s ON s.id = p.spot_id
          WHERE ${photoIsPending}) AS photo,
         (SELECT count(*)::int FROM parking_reports r JOIN parking_spots s ON s.id = r.spot_id
          LEFT JOIN parking_photos p ON p.id = r.photo_id
          WHERE ${reportIsOpen}) AS report`,
    );
    return counts;
  }

  async review(id: string): Promise<ModerationReview> {
    const [row]: (QueueRow & {
      status: ModerationReview['spot']['status'];
      author_id: string | null;
      original: Coordinates | null;
      submitted: ModerationReview['spot']['submittedPosition'];
    })[] = await this.db.query(
      `SELECT s.id, s.status, s.created_at, s.moderation_revision AS revision, s.author_id, s.moderation_reason AS reason, ${queueColumns},
         (SELECT a.previous->'coordinates' FROM moderation_actions a
          WHERE a.spot_id = s.id AND a.action = 'edit_coordinates'
          ORDER BY a.created_at, a.id LIMIT 1) AS original,
         CASE WHEN s.submitted_position IS NOT NULL THEN json_build_object(
           'latitude', ST_Y(s.submitted_position), 'longitude', ST_X(s.submitted_position),
           'accuracy', s.submitted_accuracy) END AS submitted
       FROM parking_spots s LEFT JOIN "user" u ON u.id = s.author_id
       WHERE s.id = $1 AND s.status <> 'deleted'`,
      [id],
    );
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND' });
    const item = toQueueItem(row);
    const spot = {
      ...item,
      status: row.status,
      revision: row.revision,
      authorId: row.author_id,
      originalCoordinates: row.original ?? item.coordinates,
      submittedPosition: row.submitted,
    };
    const [photos, nearby, history, reports] = await Promise.all([
      this.db.query<ModerationReview['photos']>(
        `SELECT p.id, u.nickname AS author, p.author_id AS "authorId", p.status, p.moderation_revision AS revision,
           (p.private_deleted_at IS NULL) AS "hasPrivateImage", (p.public_key IS NOT NULL) AS public,
           CASE WHEN p.submitted_position IS NOT NULL THEN json_build_object(
             'latitude', ST_Y(p.submitted_position), 'longitude', ST_X(p.submitted_position),
             'accuracy', p.submitted_accuracy) END AS "submittedPosition"
         FROM parking_photos p LEFT JOIN "user" u ON u.id = p.author_id
         WHERE p.spot_id = $1 AND p.status <> 'deleted' ORDER BY p.created_at, p.id`,
        [id],
      ),
      this.submissions.nearby(spot.coordinates, true),
      this.db.query<
        (Omit<ModerationReview['history'][number], 'createdAt'> & {
          createdAt: Date;
        })[]
      >(
        `SELECT id, moderator_nickname AS moderator, moderator_id AS "moderatorId", action,
           CASE WHEN photo_id IS NULL THEN 'spot' ELSE 'photo' END AS kind,
           coalesce(photo_id, spot_id) AS "targetId", created_at AS "createdAt"
         FROM moderation_actions WHERE spot_id = $1 ORDER BY created_at DESC, id DESC LIMIT 50`,
        [id],
      ),
      this.db.query<
        (Omit<ModerationReview['reports'][number], 'createdAt'> & {
          createdAt: Date;
        })[]
      >(
        `SELECT r.id, r.photo_id AS "photoId", u.nickname AS author, r.reason, r.comment,
           r.created_at AS "createdAt"
         FROM parking_reports r JOIN parking_spots s ON s.id = r.spot_id
         LEFT JOIN parking_photos p ON p.id = r.photo_id
         JOIN "user" u ON u.id = r.author_id
         WHERE r.spot_id = $1 AND ${reportIsOpen} ORDER BY r.created_at DESC, r.id DESC LIMIT 50`,
        [id],
      ),
    ]);
    return {
      spot,
      photos,
      nearby: nearby.spots.filter((candidate) => candidate.id !== id),
      reports: reports.map((report) => ({
        ...report,
        createdAt: report.createdAt.toISOString(),
      })),
      history: history.map((entry) => ({
        ...entry,
        createdAt: entry.createdAt.toISOString(),
      })),
    };
  }

  async photo(id: string, thumbnail: boolean) {
    const [row]: { key: string }[] = await this.db.query(
      `SELECT CASE WHEN $2 THEN private_thumbnail_key ELSE private_key END AS key
       FROM parking_photos WHERE id = $1 AND private_deleted_at IS NULL AND status <> 'deleted'`,
      [id, thumbnail],
    );
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND' });
    try {
      const { body, contentLength } = await this.storage.readPrivate(row.key);
      return new StreamableFile(body, {
        type: 'image/jpeg',
        length: contentLength,
      });
    } catch (error) {
      if ((error as { name?: string })?.name === 'NoSuchKey') {
        throw new NotFoundException({ code: 'NOT_FOUND' });
      }
      throw new ServiceUnavailableException({ code: 'STORAGE_UNAVAILABLE' });
    }
  }
}
