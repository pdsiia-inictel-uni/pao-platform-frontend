/**
 * WGS84 → UTM projection and coordinate formatting.
 *
 * <p>Equivalent line by line to the `UtmConverter` of the backend.
 *
 * <p>Why this and not proj4: the viewer only needs UTM for the live reading under
 * the cursor —the reprojection of the layers is done by GeoServer—, so a full
 * projection library would be ~40 kB for a forty line formula. More important:
 * sharing the algorithm with the backend, the coordinate seen while moving the
 * mouse and the one returned by the pixel query match exactly. With two
 * different implementations they would differ in the last decimals, and that
 * discrepancy is the kind that makes people distrust the whole system.
 */

import { formatNumber } from '../i18n/formatting';

const A = 6_378_137.0;            // WGS84 semi-major axis (m)
const F = 1 / 298.257223563;      // flattening
const K0 = 0.9996;                // scale factor at the central meridian
const FALSE_EASTING = 500_000.0;
const FALSE_NORTHING_SOUTH = 10_000_000.0;

export interface UtmCoordinate {
  readonly zone: number;
  readonly southernHemisphere: boolean;
  readonly easting: number;
  readonly northing: number;
  /** Field designation: "18S". */
  readonly designation: string;
  readonly epsg: number;
}

/** UTM zone of a longitude. The +180 edge belongs to zone 60. */
export function utmZoneOf(longitude: number): number {
  const zone = Math.floor((longitude + 180) / 6) + 1;
  return Math.min(60, Math.max(1, zone));
}

export function toUtm(longitude: number, latitude: number): UtmCoordinate {
  const zone = utmZoneOf(longitude);
  const lambda0 = (((zone - 1) * 6 - 180 + 3) * Math.PI) / 180;

  const phi = (latitude * Math.PI) / 180;
  const lambda = (longitude * Math.PI) / 180;

  const e = Math.sqrt(F * (2 - F));
  const e2 = e * e;
  const n = A / Math.sqrt(1 - Math.pow(e * Math.sin(phi), 2));
  const t = Math.pow(Math.tan(phi), 2);
  const c = Math.pow(e * Math.cos(phi), 2) / (1 - e2);
  const a = Math.cos(phi) * (lambda - lambda0);

  const m =
    A *
    ((1 - e2 / 4 - (3 * Math.pow(e, 4)) / 64 - (5 * Math.pow(e, 6)) / 256) * phi -
      ((3 * e2) / 8 + (3 * Math.pow(e, 4)) / 32 + (45 * Math.pow(e, 6)) / 1024) * Math.sin(2 * phi) +
      ((15 * Math.pow(e, 4)) / 256 + (45 * Math.pow(e, 6)) / 1024) * Math.sin(4 * phi) -
      ((35 * Math.pow(e, 6)) / 3072) * Math.sin(6 * phi));

  const easting =
    K0 *
      n *
      (a +
        ((1 - t + c) * Math.pow(a, 3)) / 6 +
        ((5 - 18 * t + t * t + 72 * c) * Math.pow(a, 5)) / 120) +
    FALSE_EASTING;

  let northing =
    K0 *
    (m +
      n *
        Math.tan(phi) *
        (Math.pow(a, 2) / 2 +
          ((5 - t + 9 * c + 4 * c * c) * Math.pow(a, 4)) / 24 +
          ((61 - 58 * t + t * t + 600 * c) * Math.pow(a, 6)) / 720));

  const southernHemisphere = latitude < 0;
  if (southernHemisphere) {
    northing += FALSE_NORTHING_SOUTH;
  }

  return {
    zone,
    southernHemisphere,
    easting,
    northing,
    designation: `${zone}${southernHemisphere ? 'S' : 'N'}`,
    epsg: (southernHemisphere ? 32700 : 32600) + zone,
  };
}

// ── Presentation format ──────────────────────────────────────────────────────

/** Decimal degrees with 6 decimals (~11 cm resolution). */
export function formatDegrees(value: number): string {
  return value.toFixed(6);
}

/** Metres with thousands separator and 2 decimals, as the language writes them. */
export function formatMetres(value: number, language: string): string {
  return formatNumber(value, language, 2);
}

/** Readable distance: metres below the kilometre, kilometres above it. */
export function formatDistance(metres: number): string {
  if (metres < 1000) {
    return `${metres.toFixed(2)} m`;
  }
  return `${(metres / 1000).toFixed(3)} km`;
}

/**
 * Readable area. Below one hectare it is shown in square metres; from there on,
 * in hectares, which is the unit of the domain.
 */
export function formatArea(squareMetres: number): string {
  if (squareMetres < 10_000) {
    return `${squareMetres.toFixed(2)} m²`;
  }
  return `${(squareMetres / 10_000).toFixed(4)} ha`;
}
