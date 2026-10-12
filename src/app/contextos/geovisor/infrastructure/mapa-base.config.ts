/**
 * Mapa base del visor: imagen satelital.
 *
 * <p><strong>Un único fondo, a propósito.</strong> Una ortofoto de aguajal se
 * compara contra la imagen aérea del mismo terreno, y cualquier rótulo, vía o
 * cartografía dibujados encima entorpecen esa comparación. Por eso el visor no
 * ofrece selector de fondos.
 *
 * <p><strong>Criterio de selección (ADR-02).</strong> Fuente gratuita y SIN clave
 * de API: una clave en el bundle es una clave pública, que caduca y obliga a
 * rotarla.
 *
 * <p><strong>Atribución.</strong> Esri la pide en sus términos de uso; OpenLayers
 * la pinta en el control de atribución, siempre presente en el mapa.
 *
 * <p><strong>El dominio de aquí y la CSP van acoplados.</strong> `img-src`
 * enumera este servidor de teselas en `angular.json` (servidor de desarrollo) y en
 * `deploy/cabeceras-seguridad.inc` (Nginx). Cambiar de proveedor obliga a tocar
 * también esas dos líneas: un fondo cuya CSP no se actualiza se queda en blanco de
 * forma ruidosa en lugar de abrir el origen con un comodín.
 *
 * <p>Es la única dependencia de internet en ejecución: sin conexión el visor sigue
 * funcionando, y lo único que se pierde es el fondo.
 *
 * <p><strong>Detalle desigual.</strong> Esri no llega a z19 en todas partes: sobre
 * los vuelos de Loreto se queda en z17. `blankTile=false` hace que responda 404
 * —en lugar de una tesela con el texto «Map data not yet available»— donde no
 * tiene imagen, y `teselas-con-respaldo.ts` amplía entonces el nivel inferior.
 */
export const MAPA_BASE_SATELITAL = {
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false',
  atribucion: '© Esri, Maxar, Earthstar Geographics',
  maxZoom: 19,
  /** Niveles que se desciende buscando imagen antes de dejar la tesela vacía (z19 → z14). */
  nivelesDeRespaldo: 5,
} as const;
