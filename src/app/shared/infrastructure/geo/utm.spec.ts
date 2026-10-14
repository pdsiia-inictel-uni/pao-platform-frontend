import { describe, expect, it } from 'vitest';

import { formatNumber } from '../i18n/formatting';
import { formatArea, formatDistance, formatMetres, toUtm, utmZoneOf } from './utm';

/**
 * These cases are deliberately the same as the ones of the `UtmConverter` of the
 * backend. The UTM conversion exists twice —in Python for the pixel sample and
 * in TypeScript for the reading under the cursor— and that duplication is only
 * acceptable while both give the same result.
 */
describe('UTM conversion', () => {

  it('assigns the zone that corresponds to the longitude', () => {
    expect(utmZoneOf(-180)).toBe(1);
    expect(utmZoneOf(-78.0)).toBe(18);   // zone 18 spans [-78, -72)
    expect(utmZoneOf(-75.0)).toBe(18);
    expect(utmZoneOf(-73.7)).toBe(18);
    expect(utmZoneOf(-72.1)).toBe(18);
    expect(utmZoneOf(-72.0)).toBe(19);   // the upper limit is already the next one
    expect(utmZoneOf(180)).toBe(60);     // the edge belongs to the last zone
  });

  it('projects a point of Loreto to UTM 18S', () => {
    const utm = toUtm(-73.7312, -4.9014);

    expect(utm.zone).toBe(18);
    expect(utm.southernHemisphere).toBe(true);
    expect(utm.designation).toBe('18S');
    expect(utm.epsg).toBe(32718);
    expect(utm.northing).toBeGreaterThan(9_000_000);
    expect(utm.easting).toBeGreaterThan(400_000);
    expect(utm.easting).toBeLessThan(700_000);
  });

  it('on the central meridian the easting is exactly the false easting', () => {
    const utm = toUtm(-75.0, -5.0);

    expect(utm.zone).toBe(18);
    expect(utm.easting).toBeCloseTo(500_000, 3);
  });

  it('in the northern hemisphere the false northing does not apply', () => {
    const utm = toUtm(-75.0, 5.0);

    expect(utm.southernHemisphere).toBe(false);
    expect(utm.designation).toBe('18N');
    expect(utm.epsg).toBe(32618);
    expect(utm.northing).toBeLessThan(1_000_000);
  });
});

describe('format of magnitudes', () => {

  it('expresses the distance in metres below the kilometre', () => {
    expect(formatDistance(945.5)).toBe('945.50 m');
    expect(formatDistance(1500)).toBe('1.500 km');
  });

  it('expresses the area in hectares from one hectare on', () => {
    // The hectare is the unit of the domain; below it square metres are used
    // because «0.02 ha» is not a figure people work with in the field.
    expect(formatArea(2500)).toBe('2500.00 m²');
    expect(formatArea(10_000)).toBe('1.0000 ha');
    expect(formatArea(42_350)).toBe('4.2350 ha');
  });

  it('writes figures as each language does', () => {
    expect(formatNumber(77288.57, 'es', 2)).toBe('77 288,57');
    expect(formatNumber(77288.57, 'en', 2)).toBe('77,288.57');
    expect(formatMetres(9490500.1, 'es')).toBe('9 490 500,10');
  });
});
