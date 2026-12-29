import {
  moderationFilterSchema,
  moderationQueueKindSchema,
  photoDecisionSchema,
  spotDecisionSchema,
  userStatusRequestSchema,
} from '@bike-parking/contracts';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, Session } from '@thallesp/nestjs-better-auth';
import type { BikeParkingSession } from '../auth/auth';
import { AdminGuard } from './admin.guard';
import { ModerationDecisionsService } from './moderation-decisions.service';
import { ModerationReadService } from './moderation-read.service';
import { ModerationUsersService } from './moderation-users.service';

function invalid() {
  return new BadRequestException({ code: 'INVALID_INPUT' });
}

@Controller('moderation')
@UseGuards(AuthGuard, AdminGuard)
export class ModerationController {
  constructor(
    private readonly read: ModerationReadService,
    private readonly decide: ModerationDecisionsService,
    private readonly users: ModerationUsersService,
  ) {}

  @Header('Cache-Control', 'private, no-store')
  @Get('queue')
  queue(
    @Query('kind') kind: unknown,
    @Query('filter') filter: unknown,
    @Query('before', new ParseUUIDPipe({ optional: true })) before?: string,
    @Query('author', new ParseUUIDPipe({ optional: true })) author?: string,
  ) {
    const kindResult = moderationQueueKindSchema.safeParse(kind ?? 'spot');
    const filterResult = moderationFilterSchema.safeParse(filter ?? 'pending');
    if (!kindResult.success || !filterResult.success) throw invalid();
    return this.read.queue(
      kindResult.data,
      filterResult.data,
      before ?? null,
      author ?? null,
    );
  }

  @Header('Cache-Control', 'private, no-store')
  @Get('summary')
  summary() {
    return this.read.summary();
  }

  @Header('Cache-Control', 'private, no-store')
  @Get('user/:id')
  user(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.profile(id);
  }

  @Header('Cache-Control', 'private, no-store')
  @Post('user/:id/status')
  @HttpCode(200)
  userStatus(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const request = userStatusRequestSchema.safeParse(body);
    if (!request.success) throw invalid();
    return this.users.setStatus(id, request.data.status);
  }

  @Header('Cache-Control', 'private, no-store')
  @Get('spot/:id')
  review(@Param('id', ParseUUIDPipe) id: string) {
    return this.read.review(id);
  }

  @Header('Cache-Control', 'private, no-store')
  @Get('photo/:id/image')
  @Header('X-Content-Type-Options', 'nosniff')
  image(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('variant') variant: unknown,
  ) {
    if (variant !== undefined && variant !== 'thumbnail' && variant !== 'full')
      throw invalid();
    return this.read.photo(id, variant !== 'full');
  }

  @Header('Cache-Control', 'private, no-store')
  @Post('spot/:id/decision')
  @HttpCode(200)
  spot(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
    @Session() session: BikeParkingSession,
  ) {
    const decision = spotDecisionSchema.safeParse(body);
    if (!decision.success) throw invalid();
    return this.decide.spot(id, decision.data, session.user);
  }

  @Header('Cache-Control', 'private, no-store')
  @Post('photo/:id/decision')
  @HttpCode(200)
  photo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
    @Session() session: BikeParkingSession,
  ) {
    const decision = photoDecisionSchema.safeParse(body);
    if (!decision.success) throw invalid();
    return this.decide.photo(id, decision.data, session.user);
  }

  @Header('Cache-Control', 'private, no-store')
  @Post('report/:id/resolve')
  @HttpCode(200)
  resolveReport(
    @Param('id', ParseUUIDPipe) id: string,
    @Session() session: BikeParkingSession,
  ) {
    return this.decide.resolveReport(id, session.user);
  }
}
