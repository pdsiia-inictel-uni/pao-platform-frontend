import TileLayer from 'ol/layer/Tile';
import { transformExtent } from 'ol/proj';
import TileWMS from 'ol/source/TileWMS';
import XYZ from 'ol/source/XYZ';
import type { Extent as OlExtent } from 'ol/extent';

import { environment } from '../../../environments/environment';
import { Extent, LayerSummary } from '../../catalog/domain/model/raster-layer.entity';
import { SATELLITE_BASE_MAP } from './base-map.config';
import { createFallbackTileLoader } from './fallback-tiles';
import { indexSld } from './wms-styles';

/** CRS of the map view and of the base tiles. */
export const VIEW_CRS = 'EPSG:3857';
/** CRS of the exchange with the API and of the catalog extents. */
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

/** Raster layer of an orthophoto, served by WMS through the proxy. */
export function createRasterLayer(layer: LayerSummary): TileLayer<TileWMS> {
  const params: Record<string, unknown> = {
    LAYERS: layer.wmsLayer,
    VERSION: environment.geoserver.version,
    FORMAT: 'image/png',
    TRANSPARENT: true,
    TILED: true,
  };

  if (layer.representation === 'INDEX_RAMP') {
    const sld = indexSld(layer.wmsLayer);
    if (sld) {
      params['SLD_BODY'] = sld;
      // And WITHOUT TILED.
      delete params['TILED'];
    }
  }

  return new TileLayer({
    source: new TileWMS({
      url: environment.geoserver.wmsUrl,
      params,
      serverType: 'geoserver',
      crossOrigin: 'anonymous',
      transition: 0,
    }),
    // Limits the requests to the real area of the orthophoto: outside it not a single tile is requested.
    extent: extentToView(layer.extent),
  });
}

/** Converts the catalog extent (WGS84) to the CRS of the view. */
export function extentToView(extent: Extent): OlExtent {
  return transformExtent(
    [extent.minLon, extent.minLat, extent.maxLon, extent.maxLat],
    GEOGRAPHIC_CRS,
    VIEW_CRS,
  );
}
