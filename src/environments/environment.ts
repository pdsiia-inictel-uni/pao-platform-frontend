// Development: ng serve forwards /api to the backend (proxy.conf.mjs), so the backend is this origin.
const backendUrl = '';

export const environment = {
  backendUrl,
  apiUrl: `${backendUrl}/api/v1`,

  /** Initial view: the whole of Peru. */
  initialView: {
    centerLonLat: [-75.02, -9.19] as [number, number],
    zoom: 5.5,
  },
};
