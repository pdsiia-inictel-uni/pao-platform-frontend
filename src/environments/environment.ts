/**
 * Environment of the application.
 *
 * <p>A single one for development and deployment, because the paths are the
 * same: they are RELATIVE on purpose. In development `proxy.conf.json` forwards
 * /api and /geoserver to the local services; when deployed, Nginx does it. So
 * development behaves like the deployment —same origin, no CORS— and the CSP can
 * keep `connect-src 'self'` in both.
 */
export const environment = {
  /** Backend API. */
  apiUrl: '/api/v1',

  geoserver: {
    /** Proxy of the dev server or of Nginx. GeoServer is never exposed directly. */
    wmsUrl: '/geoserver/wms',
    /** WMS 1.1.1: in EPSG:4326 the axis order is (lon, lat), without ambiguity. */
    version: '1.1.1',
  },

  // The base map (satellite imagery) lives in
  // map-viewer/infrastructure/base-map.config.ts. It is the only internet
  // dependency at run time; the raster layers are served from the same origin
  // and work in an isolated network.

  /** Initial view: the whole of Peru. */
  initialView: {
    centerLonLat: [-75.02, -9.19] as [number, number],
    zoom: 5.5,
  },
};
