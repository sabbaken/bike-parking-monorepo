import { parseCity } from './geoapify';

const milan = {
  result_type: 'city',
  city: 'Milan',
  state: 'Lombardy',
  country: 'Italy',
  country_code: 'it',
  place_id:
    '514d614ac91761224059acbe04b86abb4640f00101f90173af000000000000c00208',
};

describe('parseCity', () => {
  it('takes the OSM object as the city ID wherever its center is', () => {
    const expected = {
      providerId: 'osm:1:44915',
      countryCode: 'IT',
      name: 'Milan',
      countryName: 'Italy',
    };
    expect(parseCity({ results: [milan] })).toEqual(expected);
    const moved = milan.place_id.replace('514d61', '514d62');
    expect(parseCity({ results: [{ ...milan, place_id: moved }] })).toEqual(
      expected,
    );
  });

  it('keeps parts of a city together', () => {
    const [first, second] = ['Brooklyn', 'Queens'].map((name) =>
      parseCity({
        results: [
          {
            name,
            result_type: 'suburb',
            city: 'New York',
            state: 'New York',
            country: 'United States',
            country_code: 'us',
            place_id: name,
          },
        ],
      }),
    );
    expect(first).toMatchObject({
      providerId: 'name:US:New York:New York',
      name: 'New York',
    });
    expect(second).toEqual(first);
  });

  it('tells a place without a city from a broken answer', () => {
    expect(parseCity({ results: [] })).toBeNull();
    expect(parseCity({ results: [{ ...milan, city: undefined }] })).toBeNull();
    expect(() => parseCity({ error: 'oops' })).toThrow('Unexpected');
  });
});
