import { MigrationInterface, QueryRunner } from 'typeorm';

export class ParkingSubmissions1735000003000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE parking_spots ADD COLUMN moderation_reason text NOT NULL DEFAULT 'new_submission';
      CREATE INDEX parking_spots_published_distance_idx ON parking_spots USING gist ((location::geography))
        WHERE status = 'published';

      CREATE TABLE parking_upload_attempts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        author_id uuid REFERENCES "user"(id) ON DELETE SET NULL,
        idempotency_key uuid NOT NULL,
        state text NOT NULL DEFAULT 'uploading'
          CHECK (state IN ('uploading', 'cleanup', 'cleaned', 'submitted')),
        spot_id uuid REFERENCES parking_spots(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        cleanup_after timestamptz NOT NULL DEFAULT now() + interval '15 minutes',
        CHECK ((state = 'submitted') = (spot_id IS NOT NULL))
      );
      CREATE UNIQUE INDEX parking_upload_idempotency_idx ON parking_upload_attempts (author_id, idempotency_key)
        WHERE state IN ('uploading', 'submitted');
      CREATE INDEX parking_upload_author_rate_idx ON parking_upload_attempts (author_id, created_at DESC);
      CREATE INDEX parking_upload_cleanup_idx ON parking_upload_attempts (cleanup_after)
        WHERE state IN ('cleanup', 'uploading');
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE parking_upload_attempts;
      DROP INDEX parking_spots_published_distance_idx;
      ALTER TABLE parking_spots DROP COLUMN moderation_reason;
    `);
  }
}
