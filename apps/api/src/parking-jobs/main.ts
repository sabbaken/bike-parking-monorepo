import { NestFactory } from '@nestjs/core';
import { ParkingJobsModule } from './parking-jobs.module';

async function main() {
  const app = await NestFactory.createApplicationContext(ParkingJobsModule);
  app.enableShutdownHooks();
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
