import {
  reportLimits,
  submissionError,
  type CreateReport,
} from '@bike-parking/contracts';
import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { shownSpotId, spotsShownAs } from './merged-spots';

@Injectable()
export class ReportsService {
  constructor(private readonly db: DataSource) {}

  create(
    authorId: string,
    spotId: string,
    { photoId, reason, comment }: CreateReport,
  ) {
    return this.db.transaction(async (manager) => {
      // Keeps parallel requests of one author within the daily limit.
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [authorId],
      );
      const [active]: object[] = await manager.query(
        `SELECT 1 FROM "user" WHERE id = $1 AND status = 'active' FOR SHARE`,
        [authorId],
      );
      if (!active)
        throw new ForbiddenException({ code: submissionError.accountInactive });

      // A photo in the gallery may belong to a merged spot, and moderators see it only there.
      const [target]: { spot_id: string }[] = photoId
        ? await manager.query(
            `SELECT p.spot_id FROM parking_spots s JOIN parking_photos p
               ON p.spot_id IN ${spotsShownAs(shownSpotId('s'))}
             WHERE s.id = $1 AND s.status = 'published' AND p.id = $2 AND p.status = 'approved'`,
            [spotId, photoId],
          )
        : await manager.query(
            `SELECT ${shownSpotId('s')} AS spot_id FROM parking_spots s
             WHERE s.id = $1 AND s.status = 'published'`,
            [spotId],
          );
      if (!target) throw new NotFoundException({ code: 'NOT_FOUND' });

      const [{ recent }]: { recent: number }[] = await manager.query(
        `SELECT count(*)::int AS recent FROM parking_reports
         WHERE author_id = $1 AND created_at >= now() - interval '1 day'`,
        [authorId],
      );
      if (recent >= reportLimits.daily) {
        throw new HttpException(
          { code: submissionError.rateLimited },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      const [report]: { id: string }[] = await manager.query(
        `INSERT INTO parking_reports (author_id, spot_id, photo_id, reason, comment)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (author_id, spot_id, photo_id) WHERE resolved_at IS NULL
           DO UPDATE SET reason = excluded.reason, comment = excluded.comment
         RETURNING id`,
        [authorId, target.spot_id, photoId ?? null, reason, comment],
      );
      return report;
    });
  }
}
