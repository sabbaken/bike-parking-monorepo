import { DataSource } from 'typeorm';
import { databaseOptions } from '../src/database/data-source';
import { ParkingService } from '../src/parking/parking.service';
import { mergeSpots } from '../src/parking-sync/merge-spots';
import type { SourceParking } from '../src/parking-sync/provider';
import { syncRegion } from '../src/parking-sync/sync-region';

// Needs an empty PostGIS database, for example:
// TEST_DATABASE_URL=postgres://bike_parking:bike_parking@127.0.0.1:5432/parking_sync_test
const url = process.env.TEST_DATABASE_URL;

function parking(
  externalId: string,
  longitude: number,
  latitude = 52,
): SourceParking {
  return {
    externalId,
    coordinates: { longitude, latitude },
    tags: { amenity: 'bicycle_parking' },
  };
}

(url ? describe : describe.skip)('Parking sync', () => {
  let db: DataSource;
  const sync = (
    parkings: SourceParking[],
    { region = 'PL', source = 'osm', ...options } = {},
  ) => syncRegion(db, source, region, parkings, options);
  const spots = () =>
    db.query(
      `SELECT src.external_id AS id, s.status, ST_X(s.location) AS x, src.spot_id
       FROM parking_spot_sources src JOIN parking_spots s ON s.id = src.spot_id ORDER BY 1`,
    );
  const addUserSpot = async (longitude: number) => {
    const [{ id }] = await db.query(
      `INSERT INTO parking_spots (location, status) VALUES (ST_SetSRID(ST_Point($1, 52), 4326), 'published') RETURNING id`,
      [longitude],
    );
    return id;
  };
  const decide = (externalId: string, change: string) =>
    db.query(
      `UPDATE parking_spots SET ${change}, moderation_revision = moderation_revision + 1
       WHERE id = (SELECT spot_id FROM parking_spot_sources WHERE external_id = $1)`,
      [externalId],
    );

  beforeAll(async () => {
    db = await new DataSource({ ...databaseOptions, url } as any).initialize();
    await db.runMigrations();
  });
  beforeEach(() => db.query('TRUNCATE parking_spots, "user" CASCADE'));
  afterAll(() => db?.destroy());

  it('creates spots once and saves nothing in a dry run', async () => {
    const parkings = [parking('node/1', 21), parking('node/2', 21.00001)];
    expect(await sync(parkings, { dryRun: true } as any)).toMatchObject({
      created: 2,
    });
    expect(await spots()).toHaveLength(0);
    expect(await sync(parkings)).toMatchObject({ created: 2, linked: 0 });
    expect(await sync(parkings)).toMatchObject({
      created: 0,
      linked: 0,
      moved: 0,
      restored: 0,
      missing: 0,
      archived: 0,
    });
  });

  it('links a nearby user spot, keeps its place and never archives it', async () => {
    const id = await addUserSpot(21);
    expect(
      await sync([parking('node/1', 21.0001), parking('node/2', 22)]),
    ).toMatchObject({ created: 1, linked: 1 });
    await sync([parking('node/1', 21.0002), parking('node/2', 22)]);
    expect(await sync([parking('node/2', 22)])).toMatchObject({
      missing: 1,
      archived: 0,
    });
    expect((await spots())[0]).toMatchObject({
      spot_id: id,
      status: 'published',
      x: 21,
    });
  });

  it('follows the source unless a moderator moved the spot', async () => {
    await sync([parking('node/1', 21), parking('node/2', 22)]);
    await decide('node/2', 'location = ST_SetSRID(ST_Point(22.5, 52), 4326)');
    expect(
      await sync([parking('node/1', 21.1), parking('node/2', 22.1)]),
    ).toMatchObject({ moved: 1 });
    expect((await spots()).map(({ x }: { x: number }) => x)).toEqual([
      21.1, 22.5,
    ]);
  });

  it('archives what is gone and publishes it when it returns, even moved', async () => {
    const other = parking('node/2', 22);
    await sync([parking('node/1', 21), other]);
    expect(await sync([other])).toMatchObject({ archived: 1 });
    expect(await sync([parking('node/1', 21.1), other])).toMatchObject({
      restored: 1,
      moved: 1,
    });
    expect((await spots())[0]).toMatchObject({ status: 'published', x: 21.1 });
  });

  it('keeps the decision of a moderator to archive a spot', async () => {
    const other = parking('node/2', 22);
    await sync([parking('node/1', 21), other]);
    await decide('node/1', "status = 'archived'");
    await sync([parking('node/1', 21), other]);
    await sync([other]);
    await sync([parking('node/1', 21), other]);
    // The same parking drawn again under another ID.
    await sync([parking('way/9', 21), other]);
    const [first, , last] = await spots();
    expect(first).toMatchObject({ id: 'node/1', status: 'archived' });
    expect(last).toMatchObject({ id: 'way/9', spot_id: first.spot_id });
  });

  it('keeps the spot when the source replaces its ID', async () => {
    await sync([parking('node/1', 21)]);
    expect(await sync([parking('way/1', 21.00001)])).toMatchObject({
      linked: 1,
      created: 0,
      archived: 0,
    });
  });

  it('keeps a spot that has photos or another source', async () => {
    const other = parking('node/3', 23);
    await sync([parking('node/1', 21), parking('node/2', 22), other]);
    await sync([parking('city/1', 22)], { source: 'city' });
    await db.query(
      `INSERT INTO parking_photos (spot_id, private_key, private_thumbnail_key)
       SELECT spot_id, 'a', 'b' FROM parking_spot_sources WHERE external_id = 'node/1'`,
    );
    expect(await sync([other])).toMatchObject({ missing: 2, archived: 0 });
  });

  it('does not touch other regions', async () => {
    await sync([parking('node/1', 21)]);
    expect(await sync([parking('node/2', 25)], { region: 'LT' })).toMatchObject(
      { missing: 0, archived: 0 },
    );
  });

  it('shows nearby spots as one with all their photos until they are gone', async () => {
    const service = new ParkingService(db, {
      publicUrl: async (key: string) => key,
    } as any);
    const shown = async () => {
      const { markers } = await service.map({
        west: 20.9,
        south: 51.9,
        east: 21.1,
        north: 52.1,
        zoom: 18,
      });
      return markers.map(({ id }) => id).sort();
    };
    // About 5.5 m between neighbours: the last one is too far from the user spot.
    const other = parking('node/9', 25);
    const imported = [parking('node/1', 21.00008), parking('node/2', 21.00016)];
    await sync([...imported, other]);
    const user = await addUserSpot(21);
    const [first, second] = (await spots()).map(
      ({ spot_id }: { spot_id: string }) => spot_id,
    );
    await db.query(
      `INSERT INTO parking_photos (spot_id, private_key, private_thumbnail_key, public_key, public_thumbnail_key, status)
       SELECT id, id::text, id || 't', id::text, id || 't', 'approved' FROM unnest($1::uuid[]) AS id`,
      [[user, first]],
    );

    expect(await mergeSpots(db)).toEqual({ merged: 1, changed: 1 });
    expect(await mergeSpots(db)).toEqual({ merged: 1, changed: 0 });
    expect(await shown()).toEqual([user, second].sort());
    for (const id of [user, first]) {
      const spot = await service.spot(id);
      expect(spot.id).toBe(user);
      expect(spot.photos.map(({ url }) => url).sort()).toEqual(
        [user, first].sort(),
      );
    }

    // Without the shown spot the others are back at once, and the next run merges them with each other.
    await db.query(
      "UPDATE parking_spots SET status = 'archived' WHERE id = $1",
      [user],
    );
    expect(await shown()).toEqual([first, second].sort());
    expect((await service.spot(first)).photos).toHaveLength(1);
    expect(await mergeSpots(db)).toEqual({ merged: 1, changed: 2 });
    expect(await shown()).toEqual([first]);
  });

  it('refuses an empty answer and a mass removal', async () => {
    const parkings = Array.from({ length: 100 }, (_, index) =>
      parking(`node/${index}`, 10 + index / 10),
    );
    await sync(parkings);
    await expect(sync([])).rejects.toThrow('no parkings');
    await expect(sync(parkings.slice(50))).rejects.toThrow('50 of 100');
    expect(
      await sync(parkings.slice(50), { allowMassRemoval: true } as any),
    ).toMatchObject({ archived: 50 });
  });
});
