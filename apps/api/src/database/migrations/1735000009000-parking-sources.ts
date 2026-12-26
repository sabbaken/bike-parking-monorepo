import { MigrationInterface, QueryRunner } from 'typeorm';

export class ParkingSources1735000009000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // A spot can be known to several sources. location and tags are what the source said last time:
    // comparing them with the spot shows whether a moderator has moved it since.
    // archived_revision is set when the sync itself archived the spot. If the spot still has that revision
    // when the source brings the parking back, no moderator has touched it and it can be published again.
    await queryRunner.query(`
      CREATE TABLE parking_spot_sources (
        source text NOT NULL,
        external_id text NOT NULL,
        region text NOT NULL,
        spot_id uuid NOT NULL REFERENCES parking_spots(id),
        location geometry(Point, 4326) NOT NULL,
        tags jsonb NOT NULL,
        first_seen_at timestamptz NOT NULL DEFAULT now(),
        last_seen_at timestamptz NOT NULL DEFAULT now(),
        missing_since timestamptz,
        archived_revision integer,
        PRIMARY KEY (source, external_id)
      );
      CREATE INDEX parking_spot_sources_spot_idx ON parking_spot_sources (spot_id);
      CREATE INDEX parking_spot_sources_region_idx ON parking_spot_sources (source, region);

      CREATE TABLE parking_sync_runs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        source text NOT NULL,
        region text NOT NULL,
        status text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'succeeded', 'failed')),
        started_at timestamptz NOT NULL DEFAULT now(),
        finished_at timestamptz,
        result jsonb,
        error text
      );
      CREATE INDEX parking_sync_runs_region_idx ON parking_sync_runs (source, region, started_at DESC);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // Imported spots stay, but lose the link to their source: importing again would duplicate them.
    await queryRunner.query(`
      DROP TABLE parking_sync_runs, parking_spot_sources;
    `);
  }
}
