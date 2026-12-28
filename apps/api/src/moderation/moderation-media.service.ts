import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { MediaStorageService } from '../media/media-storage.service';
import { publicMediaUrl } from '../media/public-media-url';

type JobKind = 'sync_public' | 'expire_private';
interface Job {
  photo_id: string;
  spot_id: string;
  kind: JobKind;
}
interface Photo {
  status: string;
  spot_status: string;
  private_key: string;
  private_thumbnail_key: string;
  private_deleted_at: Date | null;
}

@Injectable()
export class ModerationMediaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ModerationMediaService.name);
  private running = false;
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly db: DataSource,
    private readonly storage: MediaStorageService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.run(), 2_000).unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async run() {
    if (this.running) return;
    this.running = true;
    try {
      const jobs: Job[] = await this.db.query(
        `SELECT j.photo_id, p.spot_id, j.kind FROM parking_media_jobs j
         JOIN parking_photos p ON p.id = j.photo_id WHERE j.run_after <= now()
         ORDER BY j.run_after, j.photo_id, j.kind LIMIT 10`,
      );
      for (const job of jobs)
        await this.db.transaction((manager) => this.execute(manager, job));
    } catch {
      this.logger.warn('Media job worker could not reach the database');
    } finally {
      this.running = false;
    }
  }

  private async execute(manager: EntityManager, job: Job) {
    // All decisions and workers take the spot lock before touching any of its photos or jobs.
    const [spot]: { id: string }[] = await manager.query(
      'SELECT id FROM parking_spots WHERE id = $1 FOR UPDATE SKIP LOCKED',
      [job.spot_id],
    );
    if (!spot) return;
    const [due]: { failures: number }[] = await manager.query(
      'SELECT failures FROM parking_media_jobs WHERE photo_id = $1 AND kind = $2 AND run_after <= now()',
      [job.photo_id, job.kind],
    );
    if (!due) return;

    const [photo]: Photo[] = await manager.query(
      `SELECT p.status, s.status AS spot_status, p.private_key, p.private_thumbnail_key, p.private_deleted_at
       FROM parking_photos p JOIN parking_spots s ON s.id = p.spot_id WHERE p.id = $1`,
      [job.photo_id],
    );
    try {
      if (photo) {
        if (job.kind === 'sync_public')
          await this.syncPublic(manager, job.photo_id, photo);
        else await this.expirePrivate(manager, job.photo_id, photo);
      }
    } catch {
      const delay = Math.min(900, 2 ** Math.min(due.failures + 1, 10));
      await manager.query(
        `UPDATE parking_media_jobs SET failures = failures + 1, run_after = now() + $3 * interval '1 second'
         WHERE photo_id = $1 AND kind = $2`,
        [job.photo_id, job.kind, delay],
      );
      this.logger.warn(
        `Retrying media job ${job.kind} for photo ${job.photo_id}`,
      );
      return;
    }
    await manager.query(
      'DELETE FROM parking_media_jobs WHERE photo_id = $1 AND kind = $2',
      [job.photo_id, job.kind],
    );
  }

  private async syncPublic(manager: EntityManager, id: string, photo: Photo) {
    const full = `photos/${id}/full.jpg`;
    const thumbnail = `photos/${id}/thumbnail.jpg`;
    if (
      photo.status === 'approved' &&
      photo.spot_status === 'published' &&
      !photo.private_deleted_at
    ) {
      await this.storage.publish(photo.private_key, full);
      await this.storage.publish(photo.private_thumbnail_key, thumbnail);
      await manager.query(
        'UPDATE parking_photos SET public_key = $2, public_thumbnail_key = $3 WHERE id = $1',
        [id, full, thumbnail],
      );
      return;
    }
    await this.storage.deletePublic([full, thumbnail]);
    await this.purgePublicCache([full, thumbnail]);
  }

  private async expirePrivate(
    manager: EntityManager,
    id: string,
    photo: Photo,
  ) {
    if (photo.private_deleted_at) return;
    await this.storage.deletePrivate([
      photo.private_key,
      photo.private_thumbnail_key,
    ]);
    await manager.query(
      'UPDATE parking_photos SET private_deleted_at = now(), placeholder = NULL WHERE id = $1',
      [id],
    );
  }

  private async purgePublicCache(keys: string[]) {
    const zone = process.env.CLOUDFLARE_ZONE_ID;
    const token = process.env.CLOUDFLARE_CACHE_PURGE_TOKEN;
    if (!zone && !token) return;
    const files = keys.map(publicMediaUrl);
    if (!zone || !token || files.some((url) => !url))
      throw new Error('Incomplete CDN configuration');
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(zone)}/purge_cache`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ files }),
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (
      !response.ok ||
      !((await response.json()) as { success?: boolean }).success
    ) {
      throw new Error('CDN purge failed');
    }
  }
}
