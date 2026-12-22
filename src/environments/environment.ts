export const environment = {
  /** Backend API. */
  apiUrl: '/api/v1',

  geoserver: {
    /** Proxy of the dev server or of Nginx. GeoServer is never exposed directly. */
    wmsUrl: '/geoserver/wms',
    /** WMS 1.1.1: in EPSG:4326 the axis order is (lon, lat), without ambiguity. */
    version: '1.1.1',
  },

  // The base map (satellite imagery) lives in map-viewer/infrastructure/base-map.config.ts.

  /** Initial view: the whole of Peru. */
  initialView: {
    centerLonLat: [-75.02, -9.19] as [number, number],
    zoom: 5.5,
  },
};
