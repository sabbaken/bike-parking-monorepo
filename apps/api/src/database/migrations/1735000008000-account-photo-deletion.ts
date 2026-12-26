import { MigrationInterface, QueryRunner } from 'typeorm';

export class AccountPhotoDeletion1735000008000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // The trigger hides the photos and the spots that are still in moderation in the same transaction that deletes the account.
    // The media worker deletes the files in small batches after the next midnight UTC.
    // Spots are locked first, in the same order as in moderation and the media worker.
    await queryRunner.query(`
      ALTER TABLE parking_photos
        DROP CONSTRAINT parking_photos_status_check,
        ADD CONSTRAINT parking_photos_status_check
          CHECK (status IN ('pending', 'approved', 'rejected', 'removed', 'deleted'));
      ALTER TABLE parking_spots
        DROP CONSTRAINT parking_spots_status_check,
        ADD CONSTRAINT parking_spots_status_check
          CHECK (status IN ('pending', 'published', 'rejected', 'archived', 'deleted'));

      CREATE FUNCTION soft_delete_user_content() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE
        tonight timestamptz := (date_trunc('day', now() AT TIME ZONE 'UTC') + interval '1 day') AT TIME ZONE 'UTC';
      BEGIN
        PERFORM 1 FROM parking_spots
        WHERE author_id = OLD.id OR id IN (SELECT spot_id FROM parking_photos WHERE author_id = OLD.id)
        ORDER BY id FOR UPDATE;

        INSERT INTO parking_media_jobs (photo_id, kind, run_after)
        SELECT id, 'sync_public', tonight FROM parking_photos
        WHERE author_id = OLD.id AND status = 'approved'
        ON CONFLICT (photo_id, kind) DO UPDATE
          SET run_after = least(parking_media_jobs.run_after, excluded.run_after), failures = 0;

        INSERT INTO parking_media_jobs (photo_id, kind, run_after)
        SELECT id, 'expire_private', tonight FROM parking_photos
        WHERE author_id = OLD.id AND private_deleted_at IS NULL
        ON CONFLICT (photo_id, kind) DO UPDATE
          SET run_after = least(parking_media_jobs.run_after, excluded.run_after), failures = 0;

        UPDATE parking_photos SET status = 'deleted', public_key = NULL, public_thumbnail_key = NULL,
          moderation_revision = moderation_revision + 1
        WHERE author_id = OLD.id;

        UPDATE parking_spots SET submitted_position = NULL, submitted_accuracy = NULL
        WHERE author_id = OLD.id;

        UPDATE parking_spots SET status = 'deleted', moderation_revision = moderation_revision + 1
        WHERE author_id = OLD.id AND status = 'pending';
        RETURN OLD;
      END
      $$;
      CREATE TRIGGER user_soft_delete_content BEFORE DELETE ON "user"
        FOR EACH ROW EXECUTE FUNCTION soft_delete_user_content();

      -- Archived photos are now kept for 7 days instead of 30. Jobs that already failed are due anyway.
      UPDATE parking_media_jobs SET run_after = run_after - interval '23 days'
      WHERE kind = 'expire_private' AND failures = 0;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // NOT VALID keeps the photos and spots of accounts that are already deleted.
    await queryRunner.query(`
      DROP TRIGGER user_soft_delete_content ON "user";
      DROP FUNCTION soft_delete_user_content();
      ALTER TABLE parking_photos
        DROP CONSTRAINT parking_photos_status_check,
        ADD CONSTRAINT parking_photos_status_check
          CHECK (status IN ('pending', 'approved', 'rejected', 'removed')) NOT VALID;
      ALTER TABLE parking_spots
        DROP CONSTRAINT parking_spots_status_check,
        ADD CONSTRAINT parking_spots_status_check
          CHECK (status IN ('pending', 'published', 'rejected', 'archived')) NOT VALID;
      UPDATE parking_media_jobs j SET run_after = j.run_after + interval '23 days'
      FROM parking_photos p
      WHERE p.id = j.photo_id AND p.status <> 'deleted' AND j.kind = 'expire_private' AND j.failures = 0;
    `);
  }
}
