// Public URL of the backend, from GEOPORTAL_PUBLIC_BACKEND_URL in .env.production (set by
// scripts/build-prod.mjs at build time). Same origin as the app, so connect-src 'self' and the
// session cookie (Path=/api) still apply. Its path must match APP_BASE_PATH in the backend.
declare const GEOPORTAL_PUBLIC_BACKEND_URL: string;
const backendUrl = GEOPORTAL_PUBLIC_BACKEND_URL;

export const environment = {
  backendUrl,
  apiUrl: `${backendUrl}/api/v1`,

  /** Initial view: the whole of Peru. */
  initialView: {
    centerLonLat: [-75.02, -9.19] as [number, number],
    zoom: 5.5,
  },
};
