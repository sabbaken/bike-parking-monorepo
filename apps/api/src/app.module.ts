import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { LeaderboardModule } from './leaderboard/leaderboard.module';
import { ModerationModule } from './moderation/moderation.module';
import { ParkingModule } from './parking/parking.module';

@Module({
  imports: [
    DatabaseModule,
    HealthModule,
    AuthModule,
    ParkingModule,
    ModerationModule,
    LeaderboardModule,
  ],
})
export class AppModule {}
