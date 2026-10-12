/**
 * Entorno de la aplicación.
 *
 * <p>Uno solo para desarrollo y despliegue, porque las rutas son las mismas: son
 * RELATIVAS a propósito. En desarrollo `proxy.conf.json` redirige /api y
 * /geoserver a los servicios locales; en despliegue lo hace Nginx. Así el
 * desarrollo se comporta como el despliegue —mismo origen, sin CORS— y la CSP
 * puede mantener `connect-src 'self'` en ambos.
 */
export const environment = {
  /** API del backend. */
  apiUrl: '/api/v1',

  geoserver: {
    /** Proxy del dev-server o de Nginx. GeoServer nunca se expone directamente (ADR-01). */
    wmsUrl: '/geoserver/wms',
    /** WMS 1.1.1: en EPSG:4326 el orden de ejes es (lon, lat), sin ambigüedad (ADR-06). */
    version: '1.1.1',
  },

  // El mapa base (imagen satelital, ADR-02) vive en
  // contextos/geovisor/infrastructure/mapa-base.config.ts. Es la única
  // dependencia de internet en ejecución; las capas ráster se sirven del propio
  // origen y funcionan en una red aislada.

  /** Vista inicial: Perú completo. */
  vistaInicial: {
    centroLonLat: [-75.02, -9.19] as [number, number],
    zoom: 5.5,
  },
};
