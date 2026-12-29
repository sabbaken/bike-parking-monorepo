import {
  BadRequestException,
  Controller,
  Get,
  Header,
  Query,
} from '@nestjs/common';
import { cityLeaderboardQuerySchema } from '@bike-parking/contracts';
import { LeaderboardService } from './leaderboard.service';

@Controller('leaderboard')
export class LeaderboardController {
  constructor(private readonly leaderboard: LeaderboardService) {}

  @Header('Cache-Control', 'public, max-age=300')
  @Get('cities')
  cities(@Query() raw: unknown) {
    const parsed = cityLeaderboardQuerySchema.safeParse(raw);
    if (!parsed.success)
      throw new BadRequestException({ code: 'INVALID_INPUT' });
    return this.leaderboard.cities(parsed.data.country);
  }
}
