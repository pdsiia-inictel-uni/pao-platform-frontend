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

/** Layer of results per image. */

/** Failure red. It does not take part in the coverage scale: it is a category of its own. */
const FAILED_COLOR = '#dc2626';
/** Pending amber. */
const PENDING_COLOR = '#d97706';
/** Processed without coverage: the photos of a palm inventory. */
const COUNTED_COLOR = '#475569';

/** Sequential coverage scale, from lowest to highest. */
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
  counted: COUNTED_COLOR,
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
  return coverage === null ? COUNTED_COLOR : colorForCoverage(coverage);
}

/** Style of a point. */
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

/** Builds the layer from the URL of the GeoJSON. */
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
