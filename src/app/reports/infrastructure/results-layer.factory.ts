import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import GeoJSON from 'ol/format/GeoJSON';
import Circle from 'ol/style/Circle';
import Fill from 'ol/style/Fill';
import Stroke from 'ol/style/Stroke';
import Style from 'ol/style/Style';
import type Feature from 'ol/Feature';

import { GEOGRAPHIC_CRS, VIEW_CRS } from '../../map-viewer/infrastructure/map.factory';

/** The photos of a flight. They do not measure anything by colour: the palms are in the KML layer. */
export const PHOTO_COLOR = '#475569';

const PHOTO_STYLE = new Style({
  image: new Circle({
    radius: 5,
    fill: new Fill({ color: PHOTO_COLOR }),
    stroke: new Stroke({ color: '#ffffff', width: 1.25 }),
  }),
});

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
    style: PHOTO_STYLE,
    // Above the orthophoto: these points are the reading, not the background.
    zIndex: 10,
  });
}
