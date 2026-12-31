import { minParkingZoom } from '@bike-parking/contracts';
import { DataSource } from 'typeorm';
import { databaseOptions } from '../src/database/data-source';
import { LeaderboardService } from '../src/leaderboard/leaderboard.service';
import { densityCellAt } from '../src/parking/density-grid';
import { ParkingService } from '../src/parking/parking.service';
import { mergeSpots } from '../src/parking-sync/merge-spots';
import { updateParkingDensity } from '../src/parking-sync/parking-density';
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
  beforeEach(() => db.query('TRUNCATE parking_spots, cities, "user" CASCADE'));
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
      readPublic: async (key: string) => Buffer.from(key),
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
    const photos: { id: string; spot_id: string }[] = await db.query(
      `INSERT INTO parking_photos (spot_id, private_key, private_thumbnail_key, public_key, public_thumbnail_key, status)
       SELECT id, id::text, id || 't', id::text, id || 't', 'approved' FROM unnest($1::uuid[]) AS id
       RETURNING id, spot_id`,
      [[user, first]],
    );
    const photoOf = (spot: string) =>
      photos.find(({ spot_id }) => spot_id === spot)!.id;

    expect(await mergeSpots(db)).toEqual({ merged: 1, changed: 1 });
    expect(await mergeSpots(db)).toEqual({ merged: 1, changed: 0 });
    expect(await shown()).toEqual([user, second].sort());
    for (const id of [user, first]) {
      const spot = await service.spot(id);
      expect(spot.id).toBe(user);
      expect(spot.photos.map(({ id }) => id).sort()).toEqual(
        photos.map(({ id }) => id).sort(),
      );
    }
    const image = async (id: string, thumbnail: boolean) =>
      (await service.photo(id, thumbnail)).getStream().read()?.toString();
    expect(await image(photoOf(first), false)).toBe(first);
    expect(await image(photoOf(first), true)).toBe(`${first}t`);
    // A taken down photo is closed at once, before its files are deleted.
    await db.query(
      "UPDATE parking_photos SET status = 'removed' WHERE id = $1",
      [photoOf(first)],
    );
    await expect(service.photo(photoOf(first), false)).rejects.toThrow();
    await db.query(
      "UPDATE parking_photos SET status = 'approved' WHERE id = $1",
      [photoOf(first)],
    );

    // Without the shown spot the others are back at once, and the next run merges them with each other.
    await db.query(
      "UPDATE parking_spots SET status = 'archived' WHERE id = $1",
      [user],
    );
    expect(await shown()).toEqual([first, second].sort());
    await expect(service.photo(photoOf(user), false)).rejects.toThrow();
    expect((await service.spot(first)).photos).toHaveLength(1);
    expect(await mergeSpots(db)).toEqual({ merged: 1, changed: 2 });
    expect(await shown()).toEqual([first]);
  });

  it('counts shown parkings in advance for the zoomed out map', async () => {
    const service = new ParkingService(db, {} as any);
    const area = { west: 20.9, south: 51.9, east: 21.1, north: 52.1 };
    const world = { west: -180, south: -90, east: 180, north: 90 };
    const total = (cells: { count: number }[]) =>
      cells.reduce((sum, { count }) => sum + count, 0);
    // The first two are shown as one, and the archived one isn't shown.
    await sync([
      parking('node/1', 21),
      parking('node/2', 21.00005),
      ...Array.from({ length: 40 }, (_, index) =>
        parking(`near/${index}`, 20.92 + index / 250, 51.921 + index / 250),
      ),
      parking('node/3', 21.05),
      parking('node/4', -74, 40.7),
      parking('node/5', 151, -33.9),
    ]);
    await decide('node/3', "status = 'archived'");
    await db.query(
      `INSERT INTO parking_photos (spot_id, private_key, private_thumbnail_key, public_key, public_thumbnail_key, status)
       SELECT spot_id, 'a', 'b', 'a', 'b', 'approved' FROM parking_spot_sources WHERE external_id = 'node/2'`,
    );
    await mergeSpots(db);
    expect(await updateParkingDensity(db)).toMatchObject({ parkings: 43 });
    for (let zoom = 0; zoom < minParkingZoom; zoom++)
      expect(total((await service.density({ ...world, zoom })).cells)).toBe(43);
    // Europe and America are apart even on the farthest zoom.
    const { cells: farthest } = await service.density({ ...world, zoom: 0 });
    expect(farthest.map(({ count }) => count).sort()).toEqual([1, 1, 41]);

    // Every cell of the last zoom is made of whole cells of the live map, so both show the same numbers.
    const { cells } = await service.density({
      ...area,
      zoom: minParkingZoom - 1,
    });
    const { markers } = await service.map({ ...area, zoom: minParkingZoom });
    const live = new Map<string, { count: number; hasPhotos: boolean }>();
    for (const marker of markers) {
      const { x, y } = densityCellAt(marker.coordinates, minParkingZoom - 1);
      const id = `density:${minParkingZoom - 1}:${x}:${y}`;
      const cell = live.get(id) ?? { count: 0, hasPhotos: false };
      cell.count += marker.kind === 'cluster' ? marker.count : 1;
      cell.hasPhotos ||= !!marker.hasPhotos;
      live.set(id, cell);
    }
    expect(live.size).toBeGreaterThan(1);
    expect(
      new Map(
        cells.map(({ id, count, hasPhotos }) => [id, { count, hasPhotos }]),
      ),
    ).toEqual(live);
    expect(cells.filter(({ hasPhotos }) => hasPhotos)).toHaveLength(1);
  });

  it('finds density across the 180th meridian and replaces the old one', async () => {
    const service = new ParkingService(db, {} as any);
    const counts = async (west: number, east: number, zoom: number) => {
      const { cells } = await service.density({
        west,
        south: -20,
        east,
        north: -10,
        zoom,
      });
      return cells.map(({ count }) => count);
    };
    const parkings = [
      parking('node/1', 179.9, -17),
      parking('node/2', -179.9, -17),
      parking('node/3', 21, -17),
    ];
    await sync(parkings);
    await updateParkingDensity(db);
    expect(await counts(179, -179, 10)).toEqual([1, 1]);
    expect(await counts(20, 22, 10)).toEqual([1]);
    // Both ends in the same cell: it is found once.
    expect(await counts(22, 20, 0)).toEqual([1, 1, 1]);

    await decide('node/3', "status = 'archived'");
    expect(await updateParkingDensity(db)).toMatchObject({ parkings: 2 });
    expect(await counts(20, 22, 10)).toEqual([]);
    expect(await counts(179, -179, 10)).toEqual([1, 1]);
  });

  it('ranks cities by shown parkings with photos', async () => {
    const addSpots = async (city: string, country: string, count: number) => {
      await db.query(
        `WITH city AS (
           INSERT INTO cities (provider, provider_id, country_code, names, country_names)
           VALUES ('test', $1, $2, jsonb_build_object('en', $1::text), jsonb_build_object('en', $2::text)) RETURNING id
         ), spot AS (
           INSERT INTO parking_spots (location, status)
           SELECT ST_SetSRID(ST_Point(21, 52), 4326), 'published' FROM generate_series(1, $3::int)
           RETURNING id, location
         ), photo AS (
           INSERT INTO parking_photos (spot_id, private_key, private_thumbnail_key, public_key, public_thumbnail_key, status)
           SELECT id, id::text, id || 't', id::text, id || 't', 'approved' FROM spot
         )
         INSERT INTO parking_spot_cities (spot_id, location, city_id)
         SELECT spot.id, spot.location, city.id FROM spot, city`,
        [city, country, count],
      );
      const rows: { id: string }[] = await db.query(
        `SELECT spot_id AS id FROM parking_spot_cities found JOIN cities c ON c.id = found.city_id
         WHERE c.provider_id = $1`,
        [city],
      );
      return rows.map(({ id }) => id);
    };
    const ranking = async (country?: string) => {
      const { cities } = await new LeaderboardService(db).cities(country);
      return cities.map(({ rank, name, count }) => [rank, name.en, count]);
    };
    const [merged, into] = await addSpots('Warsaw', 'PL', 3);
    const [moved] = await addSpots('Gdansk', 'PL', 2);
    await addSpots('Berlin', 'DE', 4);
    await addSpots('Vilnius', 'LT', 3);

    expect(await ranking()).toEqual([
      [1, 'Berlin', 4],
      [2, 'Vilnius', 3],
      [2, 'Warsaw', 3],
      [4, 'Gdansk', 2],
    ]);
    // Two parkings shown as one count once, and a moved one waits for its new city.
    await db.query('UPDATE parking_spots SET merged_into = $2 WHERE id = $1', [
      merged,
      into,
    ]);
    await db.query(
      'UPDATE parking_spots SET location = ST_SetSRID(ST_Point(22, 52), 4326) WHERE id = $1',
      [moved],
    );
    expect(await ranking('PL')).toEqual([
      [1, 'Warsaw', 2],
      [2, 'Gdansk', 1],
    ]);
    expect(await ranking('FR')).toEqual([]);
  });

  it('finds the city of a parking once per position', async () => {
    const id = await addUserSpot(21);
    await db.query(
      `INSERT INTO parking_photos (spot_id, private_key, private_thumbnail_key, public_key, public_thumbnail_key, status)
       VALUES ($1, 'a', 'b', 'a', 'b', 'approved')`,
      [id],
    );
    const request = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () =>
        Response.json({
          results: [
            {
              result_type: 'city',
              city: 'Warsaw',
              country: 'Poland',
              country_code: 'pl',
              place_id: 'warsaw',
            },
          ],
        }),
      );
    try {
      const service = new LeaderboardService(db);
      const geocode = () => (service as any).geocode('key');
      expect(await geocode()).toBe(true);
      expect(await geocode()).toBe(false);
      expect(request).toHaveBeenCalledTimes(1);
      await db.query(
        'UPDATE parking_spots SET location = ST_SetSRID(ST_Point(21.1, 52), 4326) WHERE id = $1',
        [id],
      );
      expect(await geocode()).toBe(true);
      expect(request).toHaveBeenCalledTimes(2);
      expect((await service.cities('PL')).cities).toMatchObject([
        {
          rank: 1,
          count: 1,
          name: { en: 'Warsaw' },
          countryCode: 'PL',
          countryName: { en: 'Poland' },
        },
      ]);
    } finally {
      request.mockRestore();
    }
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
