import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MediaModule } from '../media/media.module';
import { ParkingModule } from '../parking/parking.module';
import { AdminGuard } from './admin.guard';
import { ModerationController } from './moderation.controller';
import { ModerationDecisionsService } from './moderation-decisions.service';
import { ModerationMediaService } from './moderation-media.service';
import { ModerationReadService } from './moderation-read.service';
import { ModerationUsersService } from './moderation-users.service';

@Module({
  imports: [AuthModule, MediaModule, ParkingModule],
  controllers: [ModerationController],
  providers: [
    AdminGuard,
    ModerationReadService,
    ModerationDecisionsService,
    ModerationMediaService,
    ModerationUsersService,
  ],
})
export class ModerationModule {}
