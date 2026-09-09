/**
 * Entorno de DESARROLLO.
 *
 * <p>Las URLs son RELATIVAS a propósito, igual que en producción: `proxy.conf.json`
 * redirige /api y /geoserver a los servicios locales. Así el desarrollo se
 * comporta como el despliegue —mismo origen, sin CORS— y la CSP puede mantener
 * `connect-src 'self'` en ambos. El proyecto guía usaba URLs absolutas en
 * desarrollo y relativas en producción, lo que hacía que los problemas de origen
 * solo aparecieran al desplegar.
 */
export const environment = {
  production: false,

  /** API del backend (solo lectura). */
  apiUrl: '/api/v1',

  geoserver: {
    /** Proxy de Nginx / dev-server. GeoServer nunca se expone directamente (ADR-01). */
    wmsUrl: '/geoserver/wms',
    /** WMS 1.1.1: en EPSG:4326 el orden de ejes es (lon, lat), sin ambigüedad (ADR-06). */
    version: '1.1.1',
  },

  // Los mapas base (ADR-02) no viven aquí: son cuatro —Satelital, Híbrido,
  // Callejero y Claro— y cada uno lleva miniatura, atribución y descripción
  // propias, así que tienen archivo aparte en
  // contextos/geovisor/infrastructure/mapas-base.config.ts. Siguen siendo la
  // única dependencia de internet en ejecución; las capas ráster se sirven del
  // propio origen y funcionan en una red aislada.

  /** Vista inicial: Perú completo (mismo encuadre que el visor de la guía). */
  vistaInicial: {
    centroLonLat: [-75.02, -9.19] as [number, number],
    zoom: 5.5,
  },

  /**
   * Carga de ortofotos (fase 5) — RESPALDO ÚNICAMENTE.
   *
   * <p>La fuente de verdad es el servidor: el visor pide
   * `GET /api/v1/cargas/restricciones` al abrirse y usa lo que responda, para
   * que el límite del navegador y el del backend no puedan divergir. Este valor
   * solo se aplica si esa petición falla, y su único cometido es que la
   * validación previa siga existiendo en vez de desaparecer.
   *
   * <p>Debe coincidir con el valor por defecto de `APP_CARGA_TAMANO_MAXIMO`.
   */
  carga: {
    tamanoMaximoMb: 200,
  },
};
