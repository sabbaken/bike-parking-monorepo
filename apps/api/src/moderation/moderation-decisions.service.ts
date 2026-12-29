import type {
  Coordinates,
  PhotoDecision,
  PhotoStatus,
  SpotDecision,
  SpotStatus,
} from '@bike-parking/contracts';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { BikeParkingSession } from '../auth/auth';

interface SpotRow extends Coordinates {
  id: string;
  status: SpotStatus;
  revision: number;
}

const spotTransitions = {
  publish: { from: 'pending', to: 'published' },
  reject: { from: 'pending', to: 'rejected' },
  archive: { from: 'published', to: 'archived' },
  restore: { from: 'archived', to: 'published' },
  reopen: { from: 'rejected', to: 'pending' },
} as const;

const photoTransitions = {
  approve: { from: 'pending', to: 'approved' },
  reject: { from: 'pending', to: 'rejected' },
  hide: { from: 'approved', to: 'removed' },
  restore: { from: 'removed', to: 'approved' },
  reopen: { from: 'rejected', to: 'pending' },
} as const;

function stale() {
  return new ConflictException({ code: 'MODERATION_CONFLICT' });
}

async function lockSpot(manager: EntityManager, id: string) {
  const [spot]: SpotRow[] = await manager.query(
    `SELECT id, status, moderation_revision AS revision,
       ST_Y(location) AS latitude, ST_X(location) AS longitude
     FROM parking_spots WHERE id = $1 AND status <> 'deleted' FOR UPDATE`,
    [id],
  );
  if (!spot) throw new NotFoundException({ code: 'NOT_FOUND' });
  return spot;
}

type Moderator = BikeParkingSession['user'];
type Decision = PhotoDecision | SpotDecision;

async function audit(
  manager: EntityManager,
  moderator: Moderator,
  spotId: string,
  photoId: string | null,
  decision: Decision,
  previous: object,
  current: object,
) {
  await manager.query(
    `INSERT INTO moderation_actions
      (moderator_id, moderator_nickname, spot_id, photo_id, action, reason, previous, current)
     VALUES ($1,$2,$3,$4,$5,'',$6,$7)`,
    [
      moderator.id,
      moderator.nickname,
      spotId,
      photoId,
      decision.action,
      previous,
      current,
    ],
  );
}

// The moderator has agreed with the reports by taking their target off the map.
async function resolveReports(
  manager: EntityManager,
  moderator: Moderator,
  column: 'spot_id' | 'photo_id',
  id: string,
) {
  await manager.query(
    `UPDATE parking_reports SET resolved_at = now(), resolved_by = $2
     WHERE ${column} = $1 AND resolved_at IS NULL`,
    [id, moderator.id],
  );
}

const retainedDays = 7;

@Injectable()
export class ModerationDecisionsService {
  constructor(private readonly db: DataSource) {}

  spot(id: string, decision: SpotDecision, moderator: Moderator) {
    return this.db.transaction(async (manager) => {
      const spot = await lockSpot(manager, id);
      if (spot.revision !== decision.expectedRevision) throw stale();
      const previous = {
        status: spot.status,
        coordinates: { latitude: spot.latitude, longitude: spot.longitude },
      };
      const revision = spot.revision + 1;
      if (decision.action === 'edit_coordinates') {
        if (spot.status !== 'pending' && spot.status !== 'published')
          throw stale();
        const { longitude, latitude } = decision.coordinates;
        await manager.query(
          `UPDATE parking_spots SET location = ST_SetSRID(ST_Point($2,$3),4326),
             address = NULL, city = NULL, country = NULL, moderation_revision = $4 WHERE id = $1`,
          [id, longitude, latitude, revision],
        );
        await audit(manager, moderator, id, null, decision, previous, {
          ...previous,
          coordinates: decision.coordinates,
        });
        return { revision };
      }

      const transition = spotTransitions[decision.action];
      if (spot.status !== transition.from) throw stale();
      await manager.query(
        'UPDATE parking_spots SET status = $2, moderation_revision = $3 WHERE id = $1',
        [id, transition.to, revision],
      );

      const returned =
        decision.action === 'restore' || decision.action === 'reopen';
      if (returned) {
        // Rejected and hidden photos still expire on their own schedule.
        await manager.query(
          `DELETE FROM parking_media_jobs j USING parking_photos p
           WHERE p.id = j.photo_id AND p.spot_id = $1 AND j.kind = 'expire_private'
             AND p.status IN ('pending', 'approved')`,
          [id],
        );
      }
      if (decision.action === 'publish' || decision.action === 'restore') {
        await manager.query(
          `INSERT INTO parking_media_jobs (photo_id, kind)
           SELECT id, 'sync_public' FROM parking_photos WHERE spot_id = $1 AND status = 'approved'
           ON CONFLICT (photo_id, kind) DO UPDATE SET run_after = now(), failures = 0`,
          [id],
        );
      } else if (!returned) {
        await manager.query(
          `UPDATE parking_photos SET public_key = NULL, public_thumbnail_key = NULL
           WHERE spot_id = $1 AND public_key IS NOT NULL`,
          [id],
        );
        await manager.query(
          `INSERT INTO parking_media_jobs (photo_id, kind)
           SELECT id, 'sync_public' FROM parking_photos WHERE spot_id = $1 AND status = 'approved'
           ON CONFLICT (photo_id, kind) DO UPDATE SET run_after = now(), failures = 0`,
          [id],
        );
        await manager.query(
          `INSERT INTO parking_media_jobs (photo_id, kind, run_after)
           SELECT id, 'expire_private', now() + $2 * interval '1 day' FROM parking_photos
           WHERE spot_id = $1 AND private_deleted_at IS NULL
           ON CONFLICT (photo_id, kind) DO NOTHING`,
          [id, retainedDays],
        );
      }
      if (decision.action === 'archive')
        await resolveReports(manager, moderator, 'spot_id', id);
      await audit(manager, moderator, id, null, decision, previous, {
        ...previous,
        status: transition.to,
      });
      return { revision };
    });
  }

  // Closes a report without changing its target.
  async resolveReport(id: string, moderator: Moderator) {
    await this.db.query(
      `UPDATE parking_reports SET resolved_at = now(), resolved_by = $2
       WHERE id = $1 AND resolved_at IS NULL`,
      [id, moderator.id],
    );
    return { id };
  }

  photo(id: string, decision: PhotoDecision, moderator: Moderator) {
    return this.db.transaction(async (manager) => {
      const [reference]: { spot_id: string }[] = await manager.query(
        "SELECT spot_id FROM parking_photos WHERE id = $1 AND status <> 'deleted'",
        [id],
      );
      if (!reference) throw new NotFoundException({ code: 'NOT_FOUND' });
      const spot = await lockSpot(manager, reference.spot_id);
      const [photo]: {
        status: PhotoStatus;
        revision: number;
        expired: boolean;
      }[] = await manager.query(
        `SELECT status, moderation_revision AS revision, private_deleted_at IS NOT NULL AS expired
           FROM parking_photos WHERE id = $1 FOR UPDATE`,
        [id],
      );
      if (!photo) throw new NotFoundException({ code: 'NOT_FOUND' });
      const transition = photoTransitions[decision.action];
      const returned =
        decision.action === 'restore' || decision.action === 'reopen';
      if (
        photo.revision !== decision.expectedRevision ||
        photo.status !== transition.from ||
        (photo.expired && (decision.action === 'approve' || returned)) ||
        (spot.status !== 'pending' && spot.status !== 'published')
      )
        throw stale();
      const revision = photo.revision + 1;
      await manager.query(
        `UPDATE parking_photos SET status = $2, moderation_revision = $3,
           public_key = NULL, public_thumbnail_key = NULL WHERE id = $1`,
        [id, transition.to, revision],
      );
      if (
        decision.action === 'hide' ||
        ((decision.action === 'approve' || decision.action === 'restore') &&
          spot.status === 'published')
      ) {
        await manager.query(
          `INSERT INTO parking_media_jobs (photo_id, kind) VALUES ($1, 'sync_public')
           ON CONFLICT (photo_id, kind) DO UPDATE SET run_after = now(), failures = 0`,
          [id],
        );
      }
      if (returned) {
        await manager.query(
          "DELETE FROM parking_media_jobs WHERE photo_id = $1 AND kind = 'expire_private'",
          [id],
        );
      } else if (decision.action !== 'approve') {
        await manager.query(
          `INSERT INTO parking_media_jobs (photo_id, kind, run_after)
           VALUES ($1, 'expire_private', now() + $2 * interval '1 day')
           ON CONFLICT (photo_id, kind) DO NOTHING`,
          [id, retainedDays],
        );
      }
      if (decision.action === 'hide')
        await resolveReports(manager, moderator, 'photo_id', id);
      await audit(
        manager,
        moderator,
        spot.id,
        id,
        decision,
        { status: photo.status },
        { status: transition.to },
      );
      return { revision };
    });
  }
}
