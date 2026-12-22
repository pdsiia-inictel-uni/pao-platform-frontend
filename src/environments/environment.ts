export const environment = {
  /** Backend API. */
  apiUrl: '/api/v1',

  // The base map (satellite imagery) lives in map-viewer/infrastructure/base-map.config.ts.

  /** Initial view: the whole of Peru. */
  initialView: {
    centerLonLat: [-75.02, -9.19] as [number, number],
    zoom: 5.5,
  },
};
