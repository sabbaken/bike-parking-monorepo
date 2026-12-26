import type {
  AuthorProfile,
  Contribution,
  UserStatus,
} from '@bike-parking/contracts';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';

type ProfileRow = Omit<AuthorProfile, 'createdAt' | 'spots' | 'photos'> & {
  createdAt: Date;
};

@Injectable()
export class ModerationUsersService {
  constructor(private readonly db: DataSource) {}

  async profile(id: string): Promise<AuthorProfile> {
    const [[user], [spots], [photos]] = await Promise.all([
      this.db.query<ProfileRow[]>(
        `SELECT id, name, nickname, image, role, status, "createdAt" FROM "user" WHERE id = $1`,
        [id],
      ),
      this.db.query<Contribution[]>(
        `SELECT count(*)::int AS total, count(*) FILTER (WHERE status = 'pending')::int AS pending,
           count(*) FILTER (WHERE status = 'published')::int AS accepted
         FROM parking_spots WHERE author_id = $1`,
        [id],
      ),
      this.db.query<Contribution[]>(
        `SELECT count(*)::int AS total, count(*) FILTER (WHERE status = 'pending')::int AS pending,
           count(*) FILTER (WHERE status = 'approved')::int AS accepted
         FROM parking_photos WHERE author_id = $1`,
        [id],
      ),
    ]);
    if (!user) throw new NotFoundException({ code: 'NOT_FOUND' });
    return { ...user, createdAt: user.createdAt.toISOString(), spots, photos };
  }

  // A blocked account keeps its session, but every submission checks the status.
  async setStatus(id: string, status: UserStatus) {
    const [, changed]: [unknown, number] = await this.db.query(
      `UPDATE "user" SET status = $2, "updatedAt" = now() WHERE id = $1 AND role = 'member'`,
      [id, status],
    );
    const profile = await this.profile(id);
    if (!changed) throw new ConflictException({ code: 'USER_PROTECTED' });
    return profile;
  }
}
