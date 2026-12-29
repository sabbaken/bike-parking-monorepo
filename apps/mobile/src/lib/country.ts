import { countryCodeSchema } from '@bike-parking/contracts';
import { useQuery } from '@tanstack/react-query';
import { getLocales } from 'expo-localization';
import * as Location from 'expo-location';

async function locatedCountry() {
  if (!(await Location.getForegroundPermissionsAsync()).granted) return undefined;
  const known = await Location.getLastKnownPositionAsync();
  if (!known) return undefined;
  const [address] = await Location.reverseGeocodeAsync(known.coords);
  return address?.isoCountryCode;
}

/** The country the user is in, or the region of the device. Never asks for the location permission. */
export function useCountry() {
  return useQuery({
    queryKey: ['country'],
    queryFn: async () => {
      const code = await locatedCountry().catch(() => undefined) ?? getLocales()[0]?.regionCode;
      // A region can also be an area such as 419, Latin America.
      return countryCodeSchema.safeParse(code).data ?? null;
    },
    // Works without a network, thanks to the device region.
    networkMode: 'always',
  });
}
