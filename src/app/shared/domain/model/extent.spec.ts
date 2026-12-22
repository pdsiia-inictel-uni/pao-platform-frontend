import { describe, expect, it } from 'vitest';

import { unionExtent } from './extent';

/** Opening a project frames its KML layer AND its images: the union must hold every one of them. */
describe('union of extents', () => {

  it('holds every extent and ignores the missing ones', () => {
    expect(unionExtent([
      { minLon: -74.70, minLat: -8.60, maxLon: -74.69, maxLat: -8.59 },
      null,
      { minLon: -74.72, minLat: -8.58, maxLon: -74.71, maxLat: -8.57 },
      undefined,
    ])).toEqual({ minLon: -74.72, minLat: -8.60, maxLon: -74.69, maxLat: -8.57 });
  });

  it('is null when there is nothing to frame', () => {
    expect(unionExtent([null, undefined])).toBeNull();
    expect(unionExtent([])).toBeNull();
  });
});
