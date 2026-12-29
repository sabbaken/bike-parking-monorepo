import type { DataSource } from 'typeorm';

// Published spots closer than this are shown on the map as one.
const mergeMeters = 7.5;

interface Spot {
  id: string;
  merged_into: string | null;
}

// Spots are never changed or deleted, they only point to the one that is shown for all of them.
// Every merged spot is within the radius of the shown one, so a long row of racks doesn't collapse into a single point.
export async function mergeSpots(db: DataSource) {
  return db.transaction(async (manager) => {
    // The same lock as in syncRegion.
    await manager.query(
      "SELECT pg_advisory_xact_lock(hashtext('parking-sync'))",
    );
    const pairs: { a: string; b: string }[] = await manager.query(
      `SELECT a.id AS a, b.id AS b FROM parking_spots a JOIN parking_spots b
         ON a.id < b.id AND ST_DWithin(a.location::geography, b.location::geography, $1)
       WHERE a.status = 'published' AND b.status = 'published'`,
      [mergeMeters],
    );
    const neighbours = new Map<string, string[]>();
    for (const { a, b } of pairs) {
      neighbours.set(a, [...(neighbours.get(a) ?? []), b]);
      neighbours.set(b, [...(neighbours.get(b) ?? []), a]);
    }
    // New photos go to the shown spot. The import never archives the ones added by users, so those come first.
    const spots: Spot[] = await manager.query(
      `SELECT s.id, s.merged_into FROM parking_spots s
       WHERE s.id = ANY($1::uuid[]) OR s.merged_into IS NOT NULL
       ORDER BY s.moderation_reason = 'import',
         NOT EXISTS (SELECT 1 FROM parking_photos p WHERE p.spot_id = s.id AND p.status = 'approved'),
         s.number`,
      [[...neighbours.keys()]],
    );
    const mergedInto = new Map<string, string>();
    for (const { id } of spots) {
      if (mergedInto.has(id)) continue;
      for (const neighbour of neighbours.get(id) ?? [])
        if (!mergedInto.has(neighbour)) mergedInto.set(neighbour, id);
    }

    const changes = spots
      .map(({ id, merged_into }) => ({
        id,
        before: merged_into,
        after: mergedInto.get(id) ?? null,
      }))
      .filter(({ before, after }) => before !== after);
    if (changes.length) {
      // The foreign key locks the shown spots too, so all of them are locked in the same order as everywhere else.
      await manager.query(
        'SELECT id FROM parking_spots WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
        [changes.flatMap(({ id, after }) => (after ? [id, after] : [id]))],
      );
      await manager.query(
        `UPDATE parking_spots s SET merged_into = change.merged_into
         FROM unnest($1::uuid[], $2::uuid[]) AS change(id, merged_into) WHERE s.id = change.id`,
        [changes.map(({ id }) => id), changes.map(({ after }) => after)],
      );
    }
    return { merged: mergedInto.size, changed: changes.length };
  });
}
