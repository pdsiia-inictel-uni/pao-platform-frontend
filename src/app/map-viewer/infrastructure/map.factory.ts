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

/**
 * Construction of the layers of the viewer.
 *
 * <p>Pure functions instead of an injectable service: they keep no state and
 * depend on nothing of the framework, so they can be tested and reused without a
 * TestBed. The component decides when to create and when to destroy them.
 */

/** Background layer: the satellite imagery of `base-map.config.ts`. */
export function createBaseLayer(): TileLayer<XYZ> {
  return new TileLayer({
    source: new XYZ({
      url: SATELLITE_BASE_MAP.url,
      // These tiles cannot be used without attribution: Esri asks for it in its
      // terms of use. OpenLayers paints it in the attribution control.
      attributions: SATELLITE_BASE_MAP.attribution,
      maxZoom: SATELLITE_BASE_MAP.maxZoom,
      crossOrigin: 'anonymous',
      // Where Esri has no detail, it enlarges the lower level instead of painting
      // the «Map data not yet available» tile around the orthophoto.
      tileLoadFunction: createFallbackTileLoader(
        SATELLITE_BASE_MAP.url,
        SATELLITE_BASE_MAP.fallbackLevels,
      ),
    }),
  });
}

/**
 * Raster layer of an orthophoto, served by WMS through the proxy.
 *
 * <p>Three parameters are the difference between seeing the orthophoto and seeing
 * a black rectangle:
 * <ul>
 *   <li><b>FORMAT=image/png</b> — JPEG has no alpha channel, and transparency
 *       is a requirement here.</li>
 *   <li><b>TRANSPARENT=TRUE</b> — without it GeoServer fills the background with
 *       white (or black) instead of leaving it transparent.</li>
 *   <li><b>VERSION=1.1.1</b> — the same version the backend uses for
 *       GetFeatureInfo, so what is seen and what is queried are read the same way.</li>
 * </ul>
 *
 * <p>No SRS is given: OpenLayers adds the one of the view (EPSG:3857) to every
 * request, and GeoServer reprojects from the native UTM of the raster.
 *
 * <p>The layer is ALWAYS mounted opaque. There is no opacity setting: a
 * translucent orthophoto mixes its colour with the background, and that mix
 * reads as if it were the value of the pixel. What the viewer shows must be what
 * the pixel query returns.
 */
export function createRasterLayer(layer: LayerSummary): TileLayer<TileWMS> {
  const params: Record<string, unknown> = {
    LAYERS: layer.wmsLayer,
    VERSION: environment.geoserver.version,
    FORMAT: 'image/png',
    TRANSPARENT: true,
    TILED: true,
  };

  // A vegetation index is ONE band of values between −1 and 1: without a style,
  // GeoServer draws it in greyscale and a healthy aguajal looks like bare soil.
  // The style travels in the request (see `wms-styles.ts`).
  if (layer.representation === 'INDEX_RAMP') {
    const sld = indexSld(layer.wmsLayer);
    if (sld) {
      params['SLD_BODY'] = sld;
      // And WITHOUT TILED. That parameter invites GeoServer to serve the tile
      // from its cache (direct GeoWebCache integration), and a cached tile was
      // generated with the DEFAULT style: the request carries the style, the
      // response arrives in greyscale and nothing gives it away. The cost of not
      // caching is negligible next to publishing an index that reads wrong.
      delete params['TILED'];
    }
  }

  return new TileLayer({
    source: new TileWMS({
      url: environment.geoserver.wmsUrl,
      params,
      serverType: 'geoserver',
      crossOrigin: 'anonymous',
      // No fade between levels: in an analysis raster, mixing two resolutions
      // during the transition shows colours that do not exist.
      transition: 0,
    }),
    // Limits the requests to the real area of the orthophoto: outside it not a
    // single tile is requested.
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
