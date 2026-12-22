import TileLayer from 'ol/layer/Tile';
import { transformExtent } from 'ol/proj';
import XYZ from 'ol/source/XYZ';
import type { Extent as OlExtent } from 'ol/extent';

import { Extent } from '../../shared/domain/model/extent';
import { SATELLITE_BASE_MAP } from './base-map.config';
import { createFallbackTileLoader } from './fallback-tiles';

/** CRS of the map view and of the base tiles. */
export const VIEW_CRS = 'EPSG:3857';
/** CRS of the exchange with the API and of its extents. */
export const GEOGRAPHIC_CRS = 'EPSG:4326';

/** Construction of the layers of the viewer. */

/** Background layer: the satellite imagery of `base-map.config.ts`. */
export function createBaseLayer(): TileLayer<XYZ> {
  return new TileLayer({
    source: new XYZ({
      url: SATELLITE_BASE_MAP.url,
      // These tiles cannot be used without attribution: Esri asks for it in its terms of use.
      attributions: SATELLITE_BASE_MAP.attribution,
      maxZoom: SATELLITE_BASE_MAP.maxZoom,
      crossOrigin: 'anonymous',
      tileLoadFunction: createFallbackTileLoader(
        SATELLITE_BASE_MAP.url,
        SATELLITE_BASE_MAP.fallbackLevels,
      ),
    }),
  });
}

/** Converts an extent (WGS84) to the CRS of the view. */
export function extentToView(extent: Extent): OlExtent {
  return transformExtent(
    [extent.minLon, extent.minLat, extent.maxLon, extent.maxLat],
    GEOGRAPHIC_CRS,
    VIEW_CRS,
  );
}
