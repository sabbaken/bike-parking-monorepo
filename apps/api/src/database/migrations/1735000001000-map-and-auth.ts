import { MigrationInterface, QueryRunner } from 'typeorm';

export class MapAndAuth1735000001000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "user" (
        id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
        name text NOT NULL,
        email text NOT NULL UNIQUE,
        "emailVerified" boolean NOT NULL,
        image text,
        "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        role text NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin'))
      );
      CREATE TABLE "session" (
        id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
        "expiresAt" timestamptz NOT NULL,
        token text NOT NULL UNIQUE,
        "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" timestamptz NOT NULL,
        "ipAddress" text,
        "userAgent" text,
        "userId" uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
      );
      CREATE INDEX "session_userId_idx" ON "session" ("userId");
      CREATE TABLE account (
        id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
        "accountId" text NOT NULL,
        "providerId" text NOT NULL,
        "userId" uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        "accessToken" text,
        "refreshToken" text,
        "idToken" text,
        "accessTokenExpiresAt" timestamptz,
        "refreshTokenExpiresAt" timestamptz,
        scope text,
        password text,
        "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" timestamptz NOT NULL,
        UNIQUE ("providerId", "accountId")
      );
      CREATE INDEX "account_userId_idx" ON account ("userId");
      CREATE TABLE verification (
        id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
        identifier text NOT NULL,
        value text NOT NULL,
        "expiresAt" timestamptz NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX verification_identifier_idx ON verification (identifier);

      CREATE TABLE parking_spots (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        number integer GENERATED ALWAYS AS IDENTITY UNIQUE,
        author_id uuid REFERENCES "user"(id) ON DELETE SET NULL,
        location geometry(Point, 4326) NOT NULL,
        status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'published', 'rejected', 'archived')),
        title text,
        address text,
        city text,
        country text,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX parking_spots_location_idx ON parking_spots USING gist (location);
      CREATE INDEX parking_spots_public_location_idx ON parking_spots USING gist (location) WHERE status = 'published';
      CREATE INDEX parking_spots_author_idx ON parking_spots (author_id, created_at DESC);
      CREATE TABLE parking_photos (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        spot_id uuid NOT NULL REFERENCES parking_spots(id),
        author_id uuid REFERENCES "user"(id) ON DELETE SET NULL,
        private_key text NOT NULL UNIQUE,
        private_thumbnail_key text NOT NULL UNIQUE,
        public_key text,
        public_thumbnail_key text,
        status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'removed')),
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX parking_photos_spot_idx ON parking_photos (spot_id, created_at, id);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE parking_photos, parking_spots, verification, account, "session", "user";
    `);
  }
}
