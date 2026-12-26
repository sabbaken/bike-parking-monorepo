import { parseFeature } from './osm-provider';

function feature(coordinates: unknown, tags: Record<string, string> = {}) {
  return JSON.stringify({
    type: 'Feature',
    geometry: { coordinates },
    properties: {
      '@type': 'way',
      '@id': 42,
      amenity: 'bicycle_parking',
      ...tags,
    },
  });
}

describe('parseFeature', () => {
  it('places a closed way at the same point as a line and as a polygon', () => {
    const ring = [
      [21, 52],
      [21.2, 52],
      [21.2, 52.1],
      [21, 52.1],
      [21, 52],
    ];
    const expected = {
      externalId: 'way/42',
      coordinates: { latitude: 52.05, longitude: 21.1 },
      tags: { amenity: 'bicycle_parking', capacity: '4' },
    };
    expect(parseFeature(feature(ring, { capacity: '4' }))).toEqual(expected);
    expect(parseFeature(feature([[ring]], { capacity: '4' }))).toEqual(
      expected,
    );
  });

  it('skips parkings without public access', () => {
    expect(parseFeature(feature([21, 52], { access: 'private' }))).toBeNull();
    expect(parseFeature(feature([21, 52], { access: 'no' }))).toBeNull();
    expect(
      parseFeature(feature([21, 52], { access: 'customers' })),
    ).not.toBeNull();
  });
});
