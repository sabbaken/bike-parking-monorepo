import { z } from 'zod';

export const leaderboardSize = 100;

export const countryCodeSchema = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/);
// Without a country the leaderboard is global.
export const cityLeaderboardQuerySchema = z.object({ country: countryCodeSchema.optional() });

// Names by interface language. English is always there.
const localizedNameSchema = z.object({ en: z.string() }).catchall(z.string());
export type LocalizedName = z.infer<typeof localizedNameSchema>;

export const leaderboardCitySchema = z.object({
  id: z.string().uuid(),
  // The place within the requested scope. Cities with equal counts share it.
  rank: z.number().int().positive(),
  name: localizedNameSchema,
  countryCode: countryCodeSchema,
  countryName: localizedNameSchema,
  // Published parkings that have at least one published photo.
  count: z.number().int().positive(),
});
export type LeaderboardCity = z.infer<typeof leaderboardCitySchema>;

export const cityLeaderboardSchema = z.object({
  updatedAt: z.string().datetime(),
  cities: z.array(leaderboardCitySchema),
});
export type CityLeaderboard = z.infer<typeof cityLeaderboardSchema>;
