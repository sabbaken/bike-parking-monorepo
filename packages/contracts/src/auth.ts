import { z } from 'zod';

export const authProviderSchema = z.enum(['google', 'apple']);
export type AuthProvider = z.infer<typeof authProviderSchema>;
export const userRoleSchema = z.enum(['member', 'admin']);
export type UserRole = z.infer<typeof userRoleSchema>;
