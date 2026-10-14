/**
 * Raster layer models.
 *
 * <p>An exact mirror of the ubiquitous language of the backend: the same names,
 * the same units. When the vocabulary of client and server diverge, the
 * translation ends up being made from memory in every component; keeping them
 * aligned, reading a template is reading the domain.
 */

/** Envelope in WGS84. */
export interface Extent {
  readonly minLon: number;
  readonly minLat: number;
  readonly maxLon: number;
  readonly maxLat: number;
}

/** The four products uploaded to the geoportal. */
export type ProductType =
  | 'ORTHOMOSAIC'
  | 'VEGETATION_INDEX'
  | 'HEATMAP'
  | 'SATELLITE_IMAGE';

/**
 * How a layer is painted.
 *
 * <p>The SERVER decides it from the type and the bands, not the viewer: it is
 * the same decision that governs what is accepted when uploading it, and taking
 * it twice —once on each side— is the sure way for them to end up disagreeing.
 */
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
