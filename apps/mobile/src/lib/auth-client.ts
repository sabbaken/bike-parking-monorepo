import { expoClient } from '@better-auth/expo/client';
import { apiFetch } from '@bike-parking/queries';
import { createAuthClient } from 'better-auth/react';
import * as SecureStore from 'expo-secure-store';
import { apiUrl } from './api-url';

export const authClient = createAuthClient({
  baseURL: apiUrl,
  fetchOptions: { customFetchImpl: apiFetch },
  plugins: [expoClient({
    scheme: 'bikeparking',
    storagePrefix: 'bikeparking',
    storage: SecureStore,
    disableCache: true,
  })],
});

export async function sessionHeaders() {
  const cookie = await authClient.getCookie();
  return cookie ? { Cookie: cookie } : undefined;
}
