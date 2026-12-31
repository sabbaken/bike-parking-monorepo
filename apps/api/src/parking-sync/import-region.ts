import { Logger } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { step } from './progress';
import type { ParkingProvider } from './provider';
import { syncRegion, type SyncOptions } from './sync-region';

const logger = new Logger('ParkingSync');

export async function importRegion(
  db: DataSource,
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
    return;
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
    return;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error(`${name}: failed. ${message}`);
    await db.query(
      "UPDATE parking_sync_runs SET status = 'failed', finished_at = now(), error = $2 WHERE id = $1",
      [id, message],
    );
    throw error;
  }
}
