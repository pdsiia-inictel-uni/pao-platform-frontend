/** Envelope in WGS84. */
export interface Extent {
  readonly minLon: number;
  readonly minLat: number;
  readonly maxLon: number;
  readonly maxLat: number;
}

/** Smallest extent holding all of them; `null` if there is none. */
export function unionExtent(extents: readonly (Extent | null | undefined)[]): Extent | null {
  const present = extents.filter((e): e is Extent => !!e);
  if (present.length === 0) {
    return null;
  }
  return {
    minLon: Math.min(...present.map((e) => e.minLon)),
    minLat: Math.min(...present.map((e) => e.minLat)),
    maxLon: Math.max(...present.map((e) => e.maxLon)),
    maxLat: Math.max(...present.map((e) => e.maxLat)),
  };
}
