/** Pixel sample models — the result of the pixel query. */

export interface BandValue {
  /** Literal GeoServer name: RED_BAND, GREEN_BAND, BLUE_BAND, ALPHA_BAND. */
  readonly name: string;
  /** Intensity in [0, 255]. */
  readonly value: number;
}

export interface SampleColor {
  readonly hex: string;
  readonly rgb: string;
}

export interface Wgs84Coordinate {
  readonly lon: number;
  readonly lat: number;
}

export interface UtmPosition {
  /** Field designation: "18S" = zone 18, southern hemisphere. */
  readonly zone: string;
  readonly easting: number;
  readonly northing: number;
  readonly epsg: number;
}

export interface Coordinates {
  readonly wgs84: Wgs84Coordinate;
  readonly utm: UtmPosition;
}

export interface PixelSample {
  readonly slug: string;
  readonly coordinate: Coordinates;
  readonly noData: boolean;
  readonly bands: readonly BandValue[];
  readonly color: SampleColor | null;
  readonly queriedAt: string;
}
