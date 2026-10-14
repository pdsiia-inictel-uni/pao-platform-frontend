import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import GeoJSON from 'ol/format/GeoJSON';
import Circle from 'ol/style/Circle';
import Fill from 'ol/style/Fill';
import Stroke from 'ol/style/Stroke';
import Style from 'ol/style/Style';
import type Feature from 'ol/Feature';
import type { FeatureLike } from 'ol/Feature';

import { GEOGRAPHIC_CRS, VIEW_CRS } from '../../map-viewer/infrastructure/map.factory';
import { ImageProperties, ImageStatus } from '../domain/model/flight.entity';

/**
 * Layer of results per image.
 *
 * <p>Pure functions, like `map.factory.ts`: no state and no framework dependency.
 *
 * <p><strong>What this layer exists to show.</strong> Not «the points of the
 * flight»: WHERE the processing failed on the ground. The 46 failed images of the
 * report bring a coordinate but no measurements, and that information only
 * existed as a number —«46 failed images»— from which it could not be told
 * whether the gaps were spread out or concentrated in one area. Painted, it is
 * seen at a glance.
 */

/** Failure red. It does not take part in the coverage scale: it is a category of its own. */
const FAILED_COLOR = '#dc2626';
/** Pending amber. */
const PENDING_COLOR = '#d97706';

/**
 * Sequential coverage scale, from lowest to highest.
 *
 * <p>It is a single hue ramp (blue → green → yellow) and does NOT include red,
 * deliberately: red means «failed» and a high coverage value cannot share a
 * colour with a failure. If the scale reached red, the point of highest coverage
 * of the flight —the best data there is— would read as an error.
 */
const SCALE: readonly { readonly upTo: number; readonly color: string }[] = [
  { upTo: 5, color: '#2c7bb6' },
  { upTo: 10, color: '#00a6ca' },
  { upTo: 20, color: '#00ccbc' },
  { upTo: 35, color: '#90eb9d' },
  { upTo: 55, color: '#f9d057' },
  { upTo: Infinity, color: '#f2b705' },
];

export const LEGEND = {
  coverage: SCALE.map((band, i) => ({
    color: band.color,
    from: i === 0 ? 0 : SCALE[i - 1].upTo,
    to: band.upTo === Infinity ? null : band.upTo,
  })),
  failed: FAILED_COLOR,
  pending: PENDING_COLOR,
} as const;

export function colorForCoverage(pct: number): string {
  return (SCALE.find((band) => pct < band.upTo) ?? SCALE[SCALE.length - 1]).color;
}

export function colorForStatus(status: ImageStatus, coverage: number | null): string {
  if (status === 'FAILED') {
    return FAILED_COLOR;
  }
  if (status === 'PENDING') {
    return PENDING_COLOR;
  }
  // An OK without coverage should not exist, but if it arrived it is painted as
  // pending rather than choosing a colour of the scale that does not belong to it.
  return coverage === null ? PENDING_COLOR : colorForCoverage(coverage);
}

/**
 * Style of a point.
 *
 * <p>The failed ones are drawn BIGGER and with a thick white border. With the same
 * radius as the others, 46 points out of 200 get lost in the cloud; and they are
 * the ones that must be seen. A deliberate visual hierarchy, not an ornament.
 */
function styleOf(feature: FeatureLike): Style {
  const props = feature.getProperties() as ImageProperties;
  const failed = props.status === 'FAILED';

  return new Style({
    image: new Circle({
      radius: failed ? 6.5 : 5,
      fill: new Fill({ color: colorForStatus(props.status, props.coverage_pct) }),
      stroke: new Stroke({ color: '#ffffff', width: failed ? 2 : 1.25 }),
    }),
  });
}

const STYLE_CACHE = new WeakMap<object, Style>();

export type ResultsLayer = VectorLayer<VectorSource<Feature>>;

/**
 * Builds the layer from the URL of the GeoJSON.
 *
 * <p>The `VectorSource` downloads and parses by itself. `dataProjection` is
 * EPSG:4326 —GeoJSON always is— and `featureProjection` the CRS of the view:
 * without declaring both, the points would appear in the Gulf of Guinea.
 */
export function createResultsLayer(url: string): ResultsLayer {
  const source = new VectorSource<Feature>({
    url,
    format: new GeoJSON({
      dataProjection: GEOGRAPHIC_CRS,
      featureProjection: VIEW_CRS,
    }),
  });

  return new VectorLayer({
    source,
    // Styles are memoized per feature: without the cache, OpenLayers builds 200
    // Style objects on every frame of a pan.
    style: (feature) => {
      const cached = STYLE_CACHE.get(feature);
      if (cached) {
        return cached;
      }
      const style = styleOf(feature);
      STYLE_CACHE.set(feature, style);
      return style;
    },
    // Above the orthophoto: these points are the reading, not the background.
    zIndex: 10,
  });
}
