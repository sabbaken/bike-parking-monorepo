import { MigrationInterface, QueryRunner } from 'typeorm';

export class Moderation1735000004000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE parking_spots ADD COLUMN moderation_revision integer NOT NULL DEFAULT 0;
      ALTER TABLE parking_photos
        ADD COLUMN moderation_revision integer NOT NULL DEFAULT 0,
        ADD COLUMN private_deleted_at timestamptz;
      CREATE INDEX parking_spot_moderation_idx ON parking_spots (status, created_at DESC, id DESC);
      CREATE INDEX parking_photo_moderation_idx ON parking_photos (status, created_at DESC, id DESC);

      CREATE TABLE moderation_actions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        moderator_id uuid REFERENCES "user"(id) ON DELETE SET NULL,
        moderator_nickname text NOT NULL,
        spot_id uuid NOT NULL REFERENCES parking_spots(id),
        photo_id uuid REFERENCES parking_photos(id),
        action text NOT NULL CHECK (action IN ('publish','reject','archive','edit_coordinates','approve','hide')),
        reason text NOT NULL,
        previous jsonb NOT NULL,
        current jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX moderation_actions_spot_idx ON moderation_actions (spot_id, created_at DESC, id DESC);

      CREATE TABLE parking_media_jobs (
        photo_id uuid NOT NULL REFERENCES parking_photos(id) ON DELETE CASCADE,
        kind text NOT NULL CHECK (kind IN ('sync_public', 'expire_private')),
        run_after timestamptz NOT NULL DEFAULT now(),
        failures integer NOT NULL DEFAULT 0,
        PRIMARY KEY (photo_id, kind)
      );
      CREATE INDEX parking_media_jobs_due_idx ON parking_media_jobs (run_after, photo_id, kind);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE parking_media_jobs, moderation_actions;
      DROP INDEX parking_spot_moderation_idx, parking_photo_moderation_idx;
      ALTER TABLE parking_spots DROP COLUMN moderation_revision;
      ALTER TABLE parking_photos DROP COLUMN moderation_revision, DROP COLUMN private_deleted_at;
    `);
  }
}
