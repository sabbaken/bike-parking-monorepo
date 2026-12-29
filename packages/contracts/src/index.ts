import { z } from 'zod';

export const healthResponseSchema = z.object({ status: z.literal('ok') });
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export * from './coordinates';
export * from './auth';
export * from './parking';
export * from './submissions';
export * from './reports';
export * from './moderation';
export * from './leaderboard';
