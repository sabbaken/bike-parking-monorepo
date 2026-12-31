import {
  BadRequestException,
  Body,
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
  densityViewportSchema,
  mapViewportSchema,
  coordinatesSchema,
  createReportSchema,
  submissionError,
} from '@bike-parking/contracts';
import { AuthGuard, Session } from '@thallesp/nestjs-better-auth';
import type { Request } from 'express';
import type { BikeParkingSession } from '../auth/auth';
import { ParkingSubmissionsService } from './parking-submissions.service';
import { ParkingService } from './parking.service';
import { ReportsService } from './reports.service';

function requireUpload(
  session: BikeParkingSession,
  key: string | undefined,
): asserts key is string {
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
}

@Controller('parking')
export class ParkingController {
  constructor(
    private readonly parking: ParkingService,
    private readonly submissions: ParkingSubmissionsService,
    private readonly reports: ReportsService,
  ) {}

  @Header('Cache-Control', 'no-store')
  @Get('map')
  map(@Query() raw: unknown) {
    const parsed = mapViewportSchema.safeParse(raw);
    if (!parsed.success)
      throw new BadRequestException({ code: 'INVALID_INPUT' });
    return this.parking.map(parsed.data);
  }

  // Counted about once a day, see parking-sync/parking-density.ts.
  @Header('Cache-Control', 'no-store')
  @Get('density')
  density(@Query() raw: unknown) {
    const parsed = densityViewportSchema.safeParse(raw);
    if (!parsed.success)
      throw new BadRequestException({ code: 'INVALID_INPUT' });
    return this.parking.density(parsed.data);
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
    requireUpload(session, key);
    return this.submissions.submit(session.user.id, key, request);
  }

  @Header('Cache-Control', 'public, max-age=60')
  @Header('X-Content-Type-Options', 'nosniff')
  @Get('photo/:id/image')
  photo(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('variant') variant: unknown,
  ) {
    if (variant !== 'thumbnail' && variant !== 'full')
      throw new BadRequestException({ code: 'INVALID_INPUT' });
    return this.parking.photo(id, variant === 'thumbnail');
  }

  @Header('Cache-Control', 'private, no-store')
  @Get(':id/photo-access')
  @UseGuards(AuthGuard)
  photoAccess(
    @Session() session: BikeParkingSession,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.submissions.photoAccess(session.user.id, id);
  }

  @Post(':id/photos')
  @UseGuards(AuthGuard)
  addPhoto(
    @Session() session: BikeParkingSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: Request,
    @Headers('idempotency-key') key?: string,
  ) {
    requireUpload(session, key);
    return this.submissions.addPhoto(session.user.id, id, key, request);
  }

  @Post(':id/reports')
  @UseGuards(AuthGuard)
  report(
    @Session() session: BikeParkingSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const report = createReportSchema.safeParse(body);
    if (!report.success)
      throw new BadRequestException({ code: submissionError.invalidInput });
    return this.reports.create(session.user.id, id, report.data);
  }

  @Header('Cache-Control', 'no-store')
  @Get(':id')
  spot(@Param('id', ParseUUIDPipe) id: string) {
    return this.parking.spot(id);
  }
}
