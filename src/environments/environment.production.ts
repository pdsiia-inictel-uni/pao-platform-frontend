/**
 * Entorno de PRODUCCIÓN.
 *
 * <p>Idéntico al de desarrollo en cuanto a rutas: frontend, API y proxy de
 * GeoServer comparten origen detrás de Nginx. Que ambos archivos coincidan es
 * la señal de que el desarrollo reproduce el despliegue.
 */
export const environment = {
  production: true,

  apiUrl: '/api/v1',

  geoserver: {
    wmsUrl: '/geoserver/wms',
    version: '1.1.1',
  },

  // Los cuatro mapas base viven en
  // contextos/geovisor/infrastructure/mapas-base.config.ts, compartidos por
  // ambos entornos: son configuración de producto, no de despliegue.

  vistaInicial: {
    centroLonLat: [-75.02, -9.19] as [number, number],
    zoom: 5.5,
  },

  /**
   * Respaldo si `GET /api/v1/cargas/restricciones` no responde. La cifra que
   * gobierna de verdad es la del servidor (`APP_CARGA_TAMANO_MAXIMO`); esta solo
   * evita que la validación previa desaparezca cuando esa consulta falla.
   */
  carga: {
    tamanoMaximoMb: 200,
  },
};
