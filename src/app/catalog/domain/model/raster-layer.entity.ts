/** Raster layer models. */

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

/** The four products uploaded to the geoportal. */
export type ProductType =
  | 'ORTHOMOSAIC'
  | 'VEGETATION_INDEX'
  | 'HEATMAP'
  | 'SATELLITE_IMAGE';

/** How a layer is painted. */
export type Representation = 'COLOR' | 'INDEX_RAMP';

/** Entry of the catalog: `GET /api/v1/layers`. */
export interface LayerSummary {
  readonly slug: string;
  readonly title: string;
  /** WMS identifier for GetMap (`workspace:layer`). Only to render tiles. */
  readonly wmsLayer: string;
  readonly nativeSrid: number;
  readonly extent: Extent;
  readonly gsdCm: number | null;
  readonly capturedOn: string | null;

  /** Missing in the curated catalog, which always holds colour orthophotos. */
  readonly representation?: Representation;
  readonly productType?: ProductType;
  readonly productLabel?: string;
}

export interface Plot {
  readonly code: string;
  readonly name: string | null;
  readonly areaHa: number;
}

/** Full card: `GET /api/v1/layers/{slug}`. */
export interface LayerDetail extends LayerSummary {
  readonly description: string | null;
  readonly sensor: string | null;
  readonly bands: readonly string[];
  readonly plots: readonly Plot[];
  readonly totalAreaHa: number;
}
