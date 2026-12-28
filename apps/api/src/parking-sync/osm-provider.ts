import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rm, statfs } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { step, withProgress, type Log } from './progress';
import type { ParkingProvider, SourceParking } from './provider';

// Supported countries and their files on https://download.geofabrik.de.
// To add a country, add a line, for example DE: 'europe/germany'.
const countries: Record<string, string> = {
  PL: 'europe/poland',
};

const closedAccess = ['private', 'no'];

type Position = [number, number];
type Nested = Position | Nested[];
interface Feature {
  geometry: { coordinates: Nested };
  properties: Record<string, string | number>;
}

export function parseFeature(line: string): SourceParking | null {
  const { geometry, properties }: Feature = JSON.parse(line);
  const { '@type': type, '@id': id, ...rest } = properties;
  const tags = rest as Record<string, string>;
  if (tags.amenity !== 'bicycle_parking') return null;
  if (closedAccess.includes(tags.access)) return null;
  // The middle of the bounding box is the same whether osmium exports a closed way as a line or as a polygon.
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  const visit = (item: Nested) => {
    if (typeof item[0] !== 'number') return (item as Nested[]).forEach(visit);
    const [longitude, latitude] = item as Position;
    west = Math.min(west, longitude);
    east = Math.max(east, longitude);
    south = Math.min(south, latitude);
    north = Math.max(north, latitude);
  };
  visit(geometry.coordinates);
  const middle = (from: number, to: number) =>
    Number(((from + to) / 2).toFixed(7));
  return {
    externalId: `${type}/${id}`,
    coordinates: {
      latitude: middle(south, north),
      longitude: middle(west, east),
    },
    tags,
  };
}

const mebibytes = (bytes: number) => Math.round(bytes / 2 ** 20);

async function download(
  url: string,
  file: string,
  directory: string,
  log: Log,
) {
  const response = await fetch(url);
  if (!response.ok || !response.body)
    throw new Error(`${url} answered ${response.status}`);
  const size = Number(response.headers.get('content-length'));
  const { bavail, bsize } = await statfs(directory);
  // The filtered copy needs little space next to the original.
  if (size * 1.1 > bavail * bsize) {
    await response.body.cancel();
    throw new Error(
      `Not enough disk space: the file takes ${Math.ceil(size / 2 ** 20)} MiB`,
    );
  }
  log(
    `downloading ${size ? `${mebibytes(size)} MiB` : 'a file of unknown size'}`,
  );
  const hash = createHash('md5');
  const body = Readable.fromWeb(
    response.body as Parameters<typeof Readable.fromWeb>[0],
  );
  let received = 0;
  let last = { received, time: Date.now() };
  const progress = () => {
    const now = { received, time: Date.now() };
    const speed =
      (now.received - last.received) / ((now.time - last.time) / 1000);
    last = now;
    const total = size
      ? ` of ${mebibytes(size)} MiB (${Math.floor((received / size) * 100)}%)`
      : ' MiB';
    return `downloaded ${mebibytes(received)}${total}, ${(speed / 2 ** 20).toFixed(1)} MiB/s`;
  };
  await withProgress(log, progress, () =>
    pipeline(
      body,
      new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          received += chunk.length;
          hash.update(chunk);
          callback(null, chunk);
        },
      }),
      createWriteStream(file),
    ),
  );
  // "latest" redirects to a dated file, and its checksum can't change while we download.
  const expected = await step(log, 'checking the checksum', async () => {
    const checksum = await fetch(`${response.url}.md5`);
    if (!checksum.ok)
      throw new Error(`${response.url}.md5 answered ${checksum.status}`);
    return (await checksum.text()).split(' ')[0];
  });
  if (hash.digest('hex') !== expected)
    throw new Error(`${response.url} is damaged: the checksum differs`);
}

async function osmium(args: string[], onLine?: (line: string) => void) {
  const child = spawn('osmium', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let errors = '';
  child.stderr.on('data', (chunk) => (errors = (errors + chunk).slice(-2000)));
  const finished = new Promise<void>((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`osmium ${args[0]} failed (${code}): ${errors}`)),
    );
  });
  const read = async () => {
    for await (const line of createInterface({ input: child.stdout }))
      onLine?.(line);
  };
  await Promise.all([finished, read()]);
}

export const osmProvider: ParkingProvider = {
  source: 'osm',
  regions: Object.keys(countries),
  async load(region, log) {
    const directory = await mkdtemp(join(tmpdir(), 'parking-sync-'));
    try {
      const country = join(directory, 'country.osm.pbf');
      const filtered = join(directory, 'parkings.osm.pbf');
      await download(
        `https://download.geofabrik.de/${countries[region]}-latest.osm.pbf`,
        country,
        directory,
        log,
      );
      await step(log, 'selecting parkings', () =>
        osmium([
          'tags-filter',
          '--no-progress',
          '--remove-tags',
          '-o',
          filtered,
          country,
          'nwr/amenity=bicycle_parking',
        ]),
      );
      const parkings = new Map<string, SourceParking>();
      await step(log, 'reading parkings', () =>
        osmium(
          [
            'export',
            '--no-progress',
            '-a',
            'type,id',
            '-f',
            'geojsonseq',
            '-x',
            'print_record_separator=false',
            filtered,
          ],
          (line) => {
            const parking = parseFeature(line);
            if (parking) parkings.set(parking.externalId, parking);
          },
        ),
      );
      log(`found ${parkings.size} parkings`);
      return [...parkings.values()];
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  },
};
