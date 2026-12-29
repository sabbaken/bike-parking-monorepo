import { MigrationInterface, QueryRunner } from 'typeorm';

export class Cities1735000013000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    // Cities found by reverse geocoding, see leaderboard/leaderboard.service.ts.
    // location is the point that was geocoded: the row counts only while the spot is still there.
    // Without city_id the provider knows no city at that point.
    await queryRunner.query(`
      CREATE TABLE cities (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        provider text NOT NULL,
        provider_id text NOT NULL,
        country_code text NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
        names jsonb NOT NULL,
        country_names jsonb NOT NULL,
        UNIQUE (provider, provider_id)
      );

      CREATE TABLE parking_spot_cities (
        spot_id uuid PRIMARY KEY REFERENCES parking_spots(id) ON DELETE CASCADE,
        location geometry(Point, 4326) NOT NULL,
        city_id uuid REFERENCES cities(id),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE parking_spot_cities, cities;');
  }
}
