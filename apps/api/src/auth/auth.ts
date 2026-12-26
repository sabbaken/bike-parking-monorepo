import { expo } from '@better-auth/expo';
import { betterAuth } from 'better-auth';
import { symmetricDecrypt } from 'better-auth/crypto';
import { randomBytes } from 'node:crypto';
import { authDatabase } from './auth-database';
const google = {
  clientId: process.env.GOOGLE_OAUTH_CLIENT_ID ?? '',
  clientSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? '',
};
const apple = {
  clientId: process.env.APPLE_OAUTH_CLIENT_ID ?? '',
  clientSecret: process.env.APPLE_OAUTH_CLIENT_SECRET ?? '',
};

async function revokeApple(user: { id: string }): Promise<void> {
  const { rows } = await authDatabase.query<{ refreshToken: string }>(
    `SELECT "refreshToken" FROM "account"
     WHERE "userId" = $1 AND "providerId" = 'apple' AND "refreshToken" IS NOT NULL`,
    [user.id],
  );
  for (const { refreshToken } of rows) {
    const response = await fetch('https://appleid.apple.com/auth/revoke', {
      method: 'POST',
      body: new URLSearchParams({
        client_id: apple.clientId,
        client_secret: apple.clientSecret,
        token: await symmetricDecrypt({
          data: refreshToken,
          key: (await auth.$context).secretConfig,
        }),
        token_type_hint: 'refresh_token',
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok)
      throw new Error('Apple authorization could not be revoked');
  }
}

export const auth = betterAuth({
  appName: 'Bike Parking Map',
  database: authDatabase,
  baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3000',
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: ['bikeparking://', 'https://appleid.apple.com'],
  socialProviders: {
    ...(google.clientId && google.clientSecret ? { google } : {}),
    ...(apple.clientId && apple.clientSecret ? { apple } : {}),
  },
  account: {
    accountLinking: { enabled: false },
    encryptOAuthTokens: true,
  },
  user: {
    additionalFields: {
      status: {
        type: ['active', 'blocked'],
        defaultValue: 'active',
        input: false,
        required: true,
      },
      nickname: {
        type: 'string',
        defaultValue: () => 'Велосипедист ' + randomBytes(4).toString('hex'),
        input: false,
        required: true,
      },
      role: {
        type: ['member', 'admin'],
        defaultValue: 'member',
        input: false,
        required: true,
      },
    },
    deleteUser: { enabled: true, beforeDelete: revokeApple },
  },
  session: { expiresIn: 30 * 24 * 60 * 60 },
  advanced: { database: { generateId: 'uuid' } },
  plugins: [expo()],
});

export type BikeParkingSession = typeof auth.$Infer.Session;
