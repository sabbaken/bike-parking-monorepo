import {
  BullModule,
  InjectQueue,
  OnWorkerEvent,
  Processor,
  WorkerHost,
} from '@nestjs/bullmq';
import { Logger, Module, type OnModuleInit } from '@nestjs/common';
import type { Job, JobsOptions, Queue } from 'bullmq';
import { DataSource } from 'typeorm';
import { DatabaseModule } from '../database/database.module';
import { importRegion } from '../parking-sync/import-region';
import { mergeSpots } from '../parking-sync/merge-spots';
import { osmProvider } from '../parking-sync/osm-provider';
import { updateParkingDensity } from '../parking-sync/parking-density';

const queueName = 'parking';
const day = 24 * 60 * 60 * 1000;

type JobName = 'import-osm' | 'merge' | 'density';
type JobData = { region: string } | Record<string, never>;
type ParkingQueue = Queue<JobData, unknown, string>;

const maintenanceOptions: JobsOptions = {
  priority: 1,
  attempts: 3,
  backoff: { type: 'fixed', delay: 60_000 },
};

@Processor(queueName)
class ParkingJobs extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(ParkingJobs.name);

  constructor(
    @InjectQueue(queueName) private readonly queue: ParkingQueue,
    private readonly db: DataSource,
  ) {
    super();
  }

  async onModuleInit() {
    // Limit imports and maintenance to one active job across worker replicas.
    await this.queue.setGlobalConcurrency(1);
    await this.queue.upsertJobScheduler(
      'daily-merge',
      { every: day },
      { name: 'merge', data: {}, opts: maintenanceOptions },
    );
    for (const region of osmProvider.regions) {
      await this.queue.upsertJobScheduler(
        `monthly-osm-${region}`,
        { pattern: '0 0 1 * *', tz: 'UTC' },
        {
          name: 'import-osm',
          data: { region },
          opts: {
            priority: 2,
            attempts: 3,
            backoff: { type: 'fixed', delay: day },
          },
        },
      );
    }
    this.logger.log('Parking job schedules registered');
  }

  @OnWorkerEvent('failed')
  onJobFailed(job: Job | undefined, error: Error) {
    this.logger.error(
      `${job?.name ?? 'Parking job'} failed: ${error.message}`,
      error.stack,
    );
  }

  async process(job: Job<JobData, unknown, JobName>) {
    const jobId = encodeURIComponent(job.id ?? '');
    switch (job.name) {
      case 'import-osm': {
        const { region } = job.data;
        if (!region || !osmProvider.regions.includes(region))
          throw new Error(`Invalid OSM region: ${region}`);
        await importRegion(this.db, osmProvider, region);
        await this.queue.add(
          'merge',
          {},
          {
            ...maintenanceOptions,
            jobId: `merge-after-${jobId}`,
          },
        );
        return;
      }
      case 'merge': {
        const result = await mergeSpots(this.db);
        await this.queue.add(
          'density',
          {},
          {
            ...maintenanceOptions,
            jobId: `density-after-${jobId}`,
          },
        );
        this.logger.log(`Merging spots: done. ${JSON.stringify(result)}`);
        return result;
      }
      case 'density': {
        const result = await updateParkingDensity(this.db);
        this.logger.log(`Parking density: done. ${JSON.stringify(result)}`);
        return result;
      }
    }
  }
}

@Module({
  imports: [
    DatabaseModule,
    BullModule.forRoot({
      connection: { url: process.env.REDIS_URL ?? 'redis://127.0.0.1:6379' },
    }),
    BullModule.registerQueue({
      name: queueName,
      defaultJobOptions: {
        removeOnComplete: { age: 7 * 24 * 60 * 60, count: 1000 },
        removeOnFail: { age: 30 * 24 * 60 * 60, count: 1000 },
      },
    }),
  ],
  providers: [ParkingJobs],
})
export class ParkingJobsModule {}
