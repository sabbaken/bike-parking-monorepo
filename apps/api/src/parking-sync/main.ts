import { parseArgs } from 'node:util';
import { Logger } from '@nestjs/common';
import db from '../database/data-source';
import { importRegion } from './import-region';
import { mergeSpots } from './merge-spots';
import { osmProvider } from './osm-provider';
import { updateParkingDensity } from './parking-density';

const logger = new Logger('ParkingSync');

async function merge() {
  logger.log(`Merging spots: done. ${JSON.stringify(await mergeSpots(db))}`);
  logger.log(
    `Parking density: done. ${JSON.stringify(await updateParkingDensity(db))}`,
  );
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      source: { type: 'string', default: osmProvider.source },
      'dry-run': { type: 'boolean' },
      'allow-mass-removal': { type: 'boolean' },
      'merge-only': { type: 'boolean' },
    },
  });
  if (values['merge-only']) {
    await db.initialize();
    try {
      await merge();
    } finally {
      await db.destroy();
    }
    return;
  }

  const provider = osmProvider;
  if (provider.source !== values.source)
    throw new Error(`Unknown source ${values.source}`);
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
      try {
        await importRegion(db, provider, region, {
          dryRun: values['dry-run'],
          allowMassRemoval: values['allow-mass-removal'],
        });
      } catch (error) {
        if (values['dry-run']) throw error;
        process.exitCode = 1;
      }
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
