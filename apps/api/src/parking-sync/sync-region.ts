import type { DataSource, EntityManager } from 'typeorm';
import type { SourceParking } from './provider';

// Closer than this, parkings from different sources count as the same one.
const sameParkingMeters = 10;
// Losing more than this at once looks like a broken source rather than real changes.
const maxMissingShare = 0.1;
const minMissingToRefuse = 20;
const batchSize = 5000;

export interface SyncOptions {
  dryRun?: boolean;
  allowMassRemoval?: boolean;
}

export interface SyncResult {
  received: number;
  created: number;
  linked: number;
  moved: number;
  restored: number;
  missing: number;
  archived: number;
}

class DryRun extends Error {}

async function count(
  manager: EntityManager,
  query: string,
  parameters: unknown[] = [],
) {
  const [row]: { count: number }[] = await manager.query(query, parameters);
  return row.count;
}

async function stage(manager: EntityManager, parkings: SourceParking[]) {
  await manager.query(`
    CREATE TEMP TABLE incoming (
      external_id text PRIMARY KEY,
      location geometry(Point, 4326) NOT NULL,
      tags jsonb NOT NULL,
      spot_id uuid,
      is_new_spot boolean NOT NULL DEFAULT false
    ) ON COMMIT DROP
  `);
  for (let start = 0; start < parkings.length; start += batchSize) {
    const batch = parkings.slice(start, start + batchSize);
    await manager.query(
      `INSERT INTO incoming (external_id, location, tags)
       SELECT id, ST_SetSRID(ST_Point(longitude, latitude), 4326), tags::jsonb
       FROM unnest($1::text[], $2::double precision[], $3::double precision[], $4::text[])
         AS batch(id, longitude, latitude, tags)`,
      [
        batch.map(({ externalId }) => externalId),
        batch.map(({ coordinates }) => coordinates.longitude),
        batch.map(({ coordinates }) => coordinates.latitude),
        batch.map(({ tags }) => JSON.stringify(tags)),
      ],
    );
  }
  await manager.query('ANALYZE incoming');
}

async function refuseMassRemoval(
  manager: EntityManager,
  source: string,
  region: string,
) {
  const [{ known, missing }]: { known: number; missing: number }[] =
    await manager.query(
      `SELECT count(*)::int AS known, count(*) FILTER (WHERE i.external_id IS NULL)::int AS missing
       FROM parking_spot_sources src LEFT JOIN incoming i USING (external_id)
       WHERE src.source = $1 AND src.region = $2 AND src.missing_since IS NULL`,
      [source, region],
    );
  if (missing > Math.max(minMissingToRefuse, known * maxMissingShare))
    throw new Error(
      `${missing} of ${known} parkings are gone from the source. Nothing is changed. Check the source and run again with --allow-mass-removal if this is right`,
    );
}

async function apply(
  manager: EntityManager,
  source: string,
  region: string,
): Promise<Omit<SyncResult, 'received'>> {
  // Spots are locked first and in the same order as everywhere else. Moderators wait until the end of the sync.
  await manager.query(
    `SELECT id FROM parking_spots WHERE id IN (
       SELECT src.spot_id FROM parking_spot_sources src LEFT JOIN incoming i USING (external_id)
       WHERE src.source = $1 AND CASE WHEN i.external_id IS NULL
         THEN src.region = $2 AND src.missing_since IS NULL
         ELSE src.missing_since IS NOT NULL OR NOT (src.location = i.location) END
     ) ORDER BY id FOR UPDATE`,
    [source, region],
  );

  await manager.query(
    `UPDATE parking_spot_sources src SET missing_since = NULL FROM incoming i
     WHERE src.source = $1 AND src.external_id = i.external_id AND src.missing_since IS NOT NULL`,
    [source],
  );
  const missing = await count(
    manager,
    `WITH gone AS (
       UPDATE parking_spot_sources src SET missing_since = now()
       WHERE src.source = $1 AND src.region = $2 AND src.missing_since IS NULL
         AND NOT EXISTS (SELECT 1 FROM incoming i WHERE i.external_id = src.external_id)
       RETURNING 1
     ) SELECT count(*)::int AS count FROM gone`,
    [source, region],
  );

  // A new ID goes to the closest spot that this source doesn't know, or knew under an ID that is gone.
  // Archived spots count too: otherwise the import would publish again what a moderator has removed.
  const linked = await count(
    manager,
    `WITH pairs AS (
       SELECT i.external_id, s.id AS spot_id,
         ST_Distance(s.location::geography, i.location::geography) AS distance
       FROM incoming i JOIN parking_spots s ON s.location && ST_Expand(
         i.location,
         $2::double precision / (110000 * greatest(cos(radians(ST_Y(i.location))), 0.01)),
         $2::double precision / 110000
       )
       WHERE s.status IN ('published', 'archived')
         AND NOT EXISTS (SELECT 1 FROM parking_spot_sources known
           WHERE known.source = $1 AND known.external_id = i.external_id)
         AND NOT EXISTS (SELECT 1 FROM parking_spot_sources live
           WHERE live.spot_id = s.id AND live.source = $1 AND live.missing_since IS NULL)
     ),
     ranked AS (
       SELECT external_id, spot_id,
         row_number() OVER (PARTITION BY external_id ORDER BY distance, spot_id) AS spot_rank,
         row_number() OVER (PARTITION BY spot_id ORDER BY distance, external_id) AS parking_rank
       FROM pairs WHERE distance <= $2
     ),
     matched AS (
       UPDATE incoming i SET spot_id = r.spot_id FROM ranked r
       WHERE r.external_id = i.external_id AND r.spot_rank = 1 AND r.parking_rank = 1
       RETURNING 1
     ) SELECT count(*)::int AS count FROM matched`,
    [source, sameParkingMeters],
  );
  await manager.query(
    `UPDATE incoming i SET spot_id = gen_random_uuid(), is_new_spot = true
     WHERE spot_id IS NULL AND NOT EXISTS (SELECT 1 FROM parking_spot_sources known
       WHERE known.source = $1 AND known.external_id = i.external_id)`,
    [source],
  );
  const created = await count(
    manager,
    `WITH added AS (
       INSERT INTO parking_spots (id, location, status, moderation_reason)
       SELECT spot_id, location, 'published', 'import' FROM incoming WHERE is_new_spot
       RETURNING 1
     ) SELECT count(*)::int AS count FROM added`,
  );
  await manager.query(
    `INSERT INTO parking_spot_sources (source, external_id, region, spot_id, location, tags)
     SELECT $1, external_id, $2, spot_id, location, tags FROM incoming WHERE spot_id IS NOT NULL`,
    [source, region],
  );

  const restored = await count(
    manager,
    `WITH returned AS (
       UPDATE parking_spots s SET status = 'published', moderation_revision = moderation_revision + 1
       WHERE s.status = 'archived'
         AND EXISTS (SELECT 1 FROM parking_spot_sources src
           WHERE src.spot_id = s.id AND src.archived_revision = s.moderation_revision)
         AND EXISTS (SELECT 1 FROM parking_spot_sources live
           WHERE live.spot_id = s.id AND live.missing_since IS NULL)
       RETURNING 1
     ) SELECT count(*)::int AS count FROM returned`,
  );

  // A spot that is not where the source had it was placed by a user or a moderator, who knew better.
  const moved = await count(
    manager,
    `WITH shifted AS (
       UPDATE parking_spots s SET location = i.location, address = NULL, city = NULL, country = NULL,
         moderation_revision = moderation_revision + 1
       FROM parking_spot_sources src JOIN incoming i USING (external_id)
       WHERE src.source = $1 AND src.spot_id = s.id
         AND s.location = src.location AND NOT (src.location = i.location)
       RETURNING 1
     ) SELECT count(*)::int AS count FROM shifted`,
    [source],
  );
  // A parking on the border can be in the files of both countries and belongs to the last one that had it.
  await manager.query(
    `UPDATE parking_spot_sources src
     SET location = i.location, tags = i.tags, region = $2, last_seen_at = now()
     FROM incoming i WHERE src.source = $1 AND src.external_id = i.external_id`,
    [source, region],
  );

  // Spots added by users and spots with photos stay: they have a proof of their own.
  const archived = await count(
    manager,
    `WITH closed AS (
       UPDATE parking_spots s SET status = 'archived', moderation_revision = moderation_revision + 1
       WHERE s.status = 'published' AND s.moderation_reason = 'import'
         AND s.id IN (SELECT spot_id FROM parking_spot_sources
           WHERE source = $1 AND region = $2 AND missing_since = now())
         AND NOT EXISTS (SELECT 1 FROM parking_spot_sources live
           WHERE live.spot_id = s.id AND live.missing_since IS NULL)
         AND NOT EXISTS (SELECT 1 FROM parking_photos p
           WHERE p.spot_id = s.id AND p.status IN ('pending', 'approved'))
       RETURNING id, moderation_revision
     ),
     marked AS (
       UPDATE parking_spot_sources src SET archived_revision = closed.moderation_revision
       FROM closed WHERE src.spot_id = closed.id AND src.missing_since = now()
     ) SELECT count(*)::int AS count FROM closed`,
    [source, region],
  );

  return { created, linked, moved, restored, missing, archived };
}

export async function syncRegion(
  db: DataSource,
  source: string,
  region: string,
  parkings: SourceParking[],
  { dryRun = false, allowMassRemoval = false }: SyncOptions = {},
): Promise<SyncResult> {
  if (!parkings.length) throw new Error('The source returned no parkings');
  let result: SyncResult | undefined;
  try {
    await db.transaction(async (manager) => {
      await manager.query(
        "SELECT pg_advisory_xact_lock(hashtext('parking-sync'))",
      );
      await stage(manager, parkings);
      if (!allowMassRemoval) await refuseMassRemoval(manager, source, region);
      result = {
        received: parkings.length,
        ...(await apply(manager, source, region)),
      };
      if (dryRun) throw new DryRun();
    });
  } catch (error) {
    if (!(error instanceof DryRun)) throw error;
  }
  return result!;
}
