import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Headers,
  Post,
  Req,
  UseGuards,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import {
  mapViewportSchema,
  coordinatesSchema,
  submissionError,
} from '@bike-parking/contracts';
import { AuthGuard, Session } from '@thallesp/nestjs-better-auth';
import type { Request } from 'express';
import type { BikeParkingSession } from '../auth/auth';
import { ParkingSubmissionsService } from './parking-submissions.service';
import { ParkingService } from './parking.service';

@Controller('parking')
export class ParkingController {
  constructor(
    private readonly parking: ParkingService,
    private readonly submissions: ParkingSubmissionsService,
  ) {}

  @Header('Cache-Control', 'no-store')
  @Get('map')
  map(@Query() raw: unknown) {
    const parsed = mapViewportSchema.safeParse(raw);
    if (!parsed.success)
      throw new BadRequestException({ code: 'INVALID_INPUT' });
    return this.parking.map(parsed.data);
  }

  @Get('nearby')
  @UseGuards(AuthGuard)
  nearby(@Query() raw: Record<string, unknown>) {
    const read = (value: unknown) =>
      typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : Number.NaN;
    const parsed = coordinatesSchema.safeParse({
      latitude: read(raw.latitude),
      longitude: read(raw.longitude),
    });
    if (!parsed.success)
      throw new BadRequestException({ code: submissionError.invalidInput });
    return this.submissions.nearby(parsed.data);
  }

  @Get('mine')
  @UseGuards(AuthGuard)
  mine(
    @Session() session: BikeParkingSession,
    @Query('before', new ParseUUIDPipe({ optional: true })) before?: string,
  ) {
    return this.submissions.list(session.user.id, before);
  }

  @Post()
  @UseGuards(AuthGuard)
  submit(
    @Session() session: BikeParkingSession,
    @Req() request: Request,
    @Headers('idempotency-key') key?: string,
  ) {
    if (
      !key ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        key,
      )
    ) {
      throw new BadRequestException({ code: submissionError.invalidInput });
    }
    if (session.user.status !== 'active') {
      throw new ForbiddenException({ code: submissionError.accountInactive });
    }
    return this.submissions.submit(session.user.id, key, request);
  }

  @Header('Cache-Control', 'no-store')
  @Get(':id')
  spot(@Param('id', ParseUUIDPipe) id: string) {
    return this.parking.spot(id);
  }
}
