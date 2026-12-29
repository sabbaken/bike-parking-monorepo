import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MediaModule } from '../media/media.module';
import { ParkingSubmissionsService } from './parking-submissions.service';
import { ParkingController } from './parking.controller';
import { ParkingService } from './parking.service';
import { ReportsService } from './reports.service';

@Module({
  imports: [AuthModule, MediaModule],
  controllers: [ParkingController],
  providers: [ParkingService, ParkingSubmissionsService, ReportsService],
  exports: [ParkingService, ParkingSubmissionsService],
})
export class ParkingModule {}
