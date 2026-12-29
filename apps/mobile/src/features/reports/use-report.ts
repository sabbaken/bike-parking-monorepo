import { router } from 'expo-router';
import { authClient } from '../../lib/auth-client';

/** Opens the report form, or the sign-in screen for a guest. Without a photo the report is about the parking. */
export function useReport() {
  const session = authClient.useSession();
  return (spot: string, photo?: string) => {
    if (session.data) router.push({ pathname: '/report', params: { spot, ...(photo ? { photo } : {}) } });
    else router.push('/sign-in');
  };
}
