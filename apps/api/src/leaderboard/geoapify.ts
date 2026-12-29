import type { Coordinates } from '@bike-parking/contracts';

export interface GeoapifyCity {
  providerId: string;
  countryCode: string;
  name: string;
  countryName: string;
}

export class GeoapifyError extends Error {
  constructor(readonly status: number) {
    super(`Geoapify answered ${status}`);
  }

  // The key is rejected or the quota is over, so other requests would fail too.
  get stopsRun() {
    return [401, 403, 429].includes(this.status);
  }
}

// place_id is the center of the place, its OSM type and ID, and sometimes a name. Only the OSM object is used:
// the center moves when the city is edited in OSM, and the city would get a second ID.
function osmId(placeId: string) {
  const match =
    /^51[0-9a-f]{16}59[0-9a-f]{16}f001([0-9a-f]{2})f901([0-9a-f]{16})/i.exec(
      placeId,
    );
  if (!match) return null;
  return `osm:${Number.parseInt(match[1], 16)}:${Buffer.from(match[2], 'hex').readBigInt64LE()}`;
}

// Returns null when there is no city at the point.
export function parseCity(body: unknown): GeoapifyCity | null {
  const results = (body as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) throw new Error('Unexpected Geoapify answer');
  const place = (results[0] ?? {}) as Record<string, unknown>;
  const read = (key: string) => {
    const value = place[key];
    return typeof value === 'string' ? value.trim() : '';
  };
  const isCity = read('result_type') === 'city';
  const name = read('city') || (isCity ? read('name') : '');
  const countryCode = read('country_code').toUpperCase();
  if (!name || !/^[A-Z]{2}$/.test(countryCode)) return null;
  const placeId = read('place_id');
  return {
    // Some cities are answered with their part, such as Brooklyn in New York. Its ID is not the ID of the city.
    providerId:
      isCity && placeId
        ? (osmId(placeId) ?? placeId)
        : `name:${countryCode}:${read('state')}:${name}`,
    countryCode,
    name,
    countryName: read('country') || countryCode,
  };
}

export async function findCity(
  { latitude, longitude }: Coordinates,
  language: 'en' | 'ru',
  apiKey: string,
): Promise<GeoapifyCity | null> {
  const query = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
    type: 'city',
    lang: language,
    format: 'json',
  });
  const response = await fetch(
    `https://api.geoapify.com/v1/geocode/reverse?${query}`,
    {
      headers: { 'x-api-key': apiKey },
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!response.ok) throw new GeoapifyError(response.status);
  return parseCity(await response.json());
}
