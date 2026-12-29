import { MigrationInterface, QueryRunner } from 'typeorm';

export class Reports1735000014000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // Without photo_id the report is about the parking itself. The reasons are checked by the API.
    // Reports are deleted together with the account of their author.
    await queryRunner.query(`
      CREATE TABLE parking_reports (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        author_id uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        spot_id uuid NOT NULL REFERENCES parking_spots(id) ON DELETE CASCADE,
        photo_id uuid REFERENCES parking_photos(id) ON DELETE CASCADE,
        reason text NOT NULL,
        comment text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        resolved_at timestamptz,
        resolved_by uuid REFERENCES "user"(id) ON DELETE SET NULL
      );
      -- One open report of an author on the same parking or photo.
      CREATE UNIQUE INDEX parking_reports_open_idx ON parking_reports (author_id, spot_id, photo_id)
        NULLS NOT DISTINCT WHERE resolved_at IS NULL;
      CREATE INDEX parking_reports_queue_idx ON parking_reports (created_at DESC, id DESC);
      CREATE INDEX parking_reports_spot_idx ON parking_reports (spot_id);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE parking_reports;');
  }
}
