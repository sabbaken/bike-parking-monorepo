import { readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { Logger } from '@nestjs/common';
import db from '../database/data-source';
import { mergeSpots } from './merge-spots';
import { osmProvider } from './osm-provider';
import { updateParkingDensity } from './parking-density';
import { step } from './progress';
import type { ParkingProvider } from './provider';
import { syncRegion, type SyncOptions } from './sync-region';

const providers: ParkingProvider[] = [osmProvider];
const syncInterval = '1 month';
// Also counts runs that never finished, so a crash doesn't make the worker download the same file in a loop.
const retryInterval = '1 day';
const mergeInterval = 24 * 60 * 60 * 1000;
const checkEvery = 60 * 60 * 1000;
const checkAfterError = 60 * 1000;

const logger = new Logger('ParkingSync');

async function run(
  provider: ParkingProvider,
  region: string,
  options: SyncOptions = {},
) {
  const { source } = provider;
  const name = `${source} ${region}`;
  logger.log(`${name}: loading`);
  const log = (message: string) => logger.log(`${name}: ${message}`);
  const sync = async () => {
    const parkings = await provider.load(region, log);
    return step(log, 'updating the database', () =>
      syncRegion(db, source, region, parkings, options),
    );
  };
  if (options.dryRun) {
    const result = await sync();
    logger.log(`${name}: dry run, nothing is saved. ${JSON.stringify(result)}`);
    return true;
  }
  const [{ id }]: { id: string }[] = await db.query(
    'INSERT INTO parking_sync_runs (source, region) VALUES ($1, $2) RETURNING id',
    [source, region],
  );
  try {
    const result = await sync();
    await db.query(
      "UPDATE parking_sync_runs SET status = 'succeeded', finished_at = now(), result = $2 WHERE id = $1",
      [id, result],
    );
    logger.log(`${name}: done. ${JSON.stringify(result)}`);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error(`${name}: failed. ${message}`);
    await db.query(
      "UPDATE parking_sync_runs SET status = 'failed', finished_at = now(), error = $2 WHERE id = $1",
      [id, message],
    );
    return false;
  }
}

async function merge() {
  logger.log(`Merging spots: done. ${JSON.stringify(await mergeSpots(db))}`);
  logger.log(
    `Parking density: done. ${JSON.stringify(await updateParkingDensity(db))}`,
  );
}

async function isDue({ source }: ParkingProvider, region: string) {
  const [{ due }]: { due: boolean }[] = await db.query(
    `SELECT NOT EXISTS (
       SELECT 1 FROM parking_sync_runs WHERE source = $1 AND region = $2
         AND (started_at > now() - $4::interval
           OR (status = 'succeeded' AND started_at > now() - $3::interval))
     ) AS due`,
    [source, region, syncInterval, retryInterval],
  );
  return due;
}

async function watch() {
  // A killed worker leaves its country file behind.
  for (const entry of await readdir(tmpdir()))
    if (entry.startsWith('parking-sync-'))
      await rm(join(tmpdir(), entry), { recursive: true, force: true });
  // Merges once after a start, then daily and after every import.
  let mergeAt = 0;
  for (;;) {
    let pause = checkEvery;
    try {
      if (!db.isInitialized) await db.initialize();
      for (const provider of providers)
        for (const region of provider.regions)
          if (await isDue(provider, region)) {
            await run(provider, region);
            mergeAt = 0;
          }
      if (Date.now() >= mergeAt) {
        await merge();
        mergeAt = Date.now() + mergeInterval;
      }
    } catch (error) {
      logger.error(error instanceof Error ? error.message : String(error));
      pause = checkAfterError;
    }
    await sleep(pause);
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      watch: { type: 'boolean' },
      source: { type: 'string', default: osmProvider.source },
      'dry-run': { type: 'boolean' },
      'allow-mass-removal': { type: 'boolean' },
      'merge-only': { type: 'boolean' },
    },
  });
  if (values.watch) return watch();
  if (values['merge-only']) {
    await db.initialize();
    try {
      await merge();
    } finally {
      await db.destroy();
    }
    return;
  }

  const provider = providers.find(({ source }) => source === values.source);
  if (!provider) throw new Error(`Unknown source ${values.source}`);
  const unknown = positionals.filter(
    (name) => !provider.regions.includes(name),
  );
  if (!positionals.length || unknown.length)
    throw new Error(
      `Choose regions of ${provider.source}: ${provider.regions.join(', ')}`,
    );
  await db.initialize();
  try {
    for (const region of positionals) {
      const succeeded = await run(provider, region, {
        dryRun: values['dry-run'],
        allowMassRemoval: values['allow-mass-removal'],
      });
      if (!succeeded) process.exitCode = 1;
    }
    if (!values['dry-run']) await merge();
  } finally {
    await db.destroy();
  }
}

main().catch((error) => {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
