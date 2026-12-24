import {
  BadRequestException,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { mapViewportSchema } from '@bike-parking/contracts';
import { ParkingService } from './parking.service';

@Controller('parking')
export class ParkingController {
  constructor(private readonly parking: ParkingService) {}

  @Get('map')
  map(@Query() raw: unknown) {
    const parsed = mapViewportSchema.safeParse(raw);
    if (!parsed.success)
      throw new BadRequestException({ code: 'INVALID_INPUT' });
    return this.parking.map(parsed.data);
  }

  @Get(':id')
  spot(@Param('id', ParseUUIDPipe) id: string) {
    return this.parking.spot(id);
  }
}
