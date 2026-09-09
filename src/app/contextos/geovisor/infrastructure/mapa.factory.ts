import TileLayer from 'ol/layer/Tile';
import { transformExtent } from 'ol/proj';
import TileWMS from 'ol/source/TileWMS';
import XYZ from 'ol/source/XYZ';
import type { Extent } from 'ol/extent';

import { environment } from '../../../../environments/environment';
import { CapaResumen, Extension } from '../../catalogo/domain/capa-raster.model';
import { DefinicionMapaBase, OrigenTeselas } from './mapas-base.config';

/** SRC de la vista del mapa y de las teselas base. */
export const SRC_VISTA = 'EPSG:3857';
/** SRC de intercambio con la API y de las extensiones del catálogo. */
export const SRC_GEOGRAFICO = 'EPSG:4326';

/**
 * Construcción de las capas del visor.
 *
 * <p>Funciones puras en lugar de un servicio inyectable: no guardan estado ni
 * dependen de nada del framework, así que se pueden probar y reutilizar sin
 * levantar un TestBed. El componente decide cuándo crearlas y cuándo destruirlas.
 */

/**
 * Capas de fondo de un mapa base (ADR-02: teselas de internet).
 *
 * <p>Una sola función para los cuatro mapas base, en lugar de una por proveedor:
 * lo único que los distingue son datos, y esos datos viven en
 * `mapas-base.config.ts`. Añadir un fondo nuevo no toca este archivo.
 *
 * <p>Devuelve una LISTA porque un mapa base puede necesitar más de una capa: el
 * híbrido apila sobre la imagen las vías y los topónimos de Esri, sin los cuales
 * no hay forma de situarse sobre la selva. El orden de la lista es el orden de
 * apilado: primero el fondo y después cada sobrepuesta, en el orden declarado.
 */
export function crearCapasBase(definicion: DefinicionMapaBase): TileLayer<XYZ>[] {
  return [
    crearCapaXyz(definicion.fondo, definicion.nombre),
    ...definicion.sobrepuestas.map((origen, indice) =>
      crearCapaXyz(origen, `${definicion.nombre} · sobrepuesta ${indice + 1}`),
    ),
  ];
}

function crearCapaXyz(origen: OrigenTeselas, titulo: string): TileLayer<XYZ> {
  return new TileLayer({
    source: new XYZ({
      urls: [...origen.urls],
      // Sin atribución no se pueden usar estas teselas: OSM (ODbL) y CARTO lo
      // exigen, y Esri lo pide en sus términos. OpenLayers la pinta en el
      // control de atribución del mapa.
      attributions: origen.atribucion || undefined,
      maxZoom: origen.maxZoom,
      crossOrigin: 'anonymous',
    }),
    properties: { titulo, tipoCapa: 'base' },
  });
}

/**
 * Capa ráster de una ortofoto, servida por WMS a través del proxy.
 *
 * <p>Tres parámetros son la diferencia entre ver la ortofoto y ver un rectángulo
 * negro:
 * <ul>
 *   <li><b>FORMAT=image/png</b> — JPEG no tiene canal alfa. El visor de la guía
 *       usaba {@code image/jpeg} para sus teselas WMTS y por eso allí no había
 *       transparencia que preservar; aquí es un requisito.</li>
 *   <li><b>TRANSPARENT=TRUE</b> — sin esto GeoServer rellena el fondo de blanco
 *       (o negro) en lugar de dejarlo transparente.</li>
 *   <li><b>VERSION=1.1.1</b> — misma versión que usa el backend para
 *       GetFeatureInfo (ADR-06), de modo que lo que se ve y lo que se consulta
 *       se interpretan igual.</li>
 * </ul>
 *
 * <p>No se indica SRS: OpenLayers añade el de la vista (EPSG:3857) en cada
 * petición, y GeoServer reproyecta desde el UTM nativo del ráster (ADR-05).
 *
 * <p>La capa se monta SIEMPRE opaca. No hay ajuste de opacidad: una ortofoto
 * traslúcida mezcla su color con el del fondo, y esa mezcla se lee como si fuera
 * el valor del píxel. Lo que el visor muestra tiene que ser lo que la consulta
 * de píxel devuelve.
 */
export function crearCapaRaster(capa: CapaResumen): TileLayer<TileWMS> {
  return new TileLayer({
    source: new TileWMS({
      url: environment.geoserver.wmsUrl,
      params: {
        LAYERS: capa.wmsLayer,
        VERSION: environment.geoserver.version,
        FORMAT: 'image/png',
        TRANSPARENT: true,
        TILED: true,
      },
      serverType: 'geoserver',
      crossOrigin: 'anonymous',
      // Sin desvanecido entre niveles: en un ráster de análisis, mezclar dos
      // resoluciones durante la transición muestra colores que no existen.
      transition: 0,
    }),
    // Acota las peticiones al área real de la ortofoto: fuera de ella no se
    // pide una sola tesela.
    extent: extensionAVista(capa.extension),
    properties: { titulo: capa.titulo, slug: capa.slug, tipoCapa: 'raster' },
  });
}

/** Convierte la extensión del catálogo (WGS84) al SRC de la vista. */
export function extensionAVista(extension: Extension): Extent {
  return transformExtent(
    [extension.minLon, extension.minLat, extension.maxLon, extension.maxLat],
    SRC_GEOGRAFICO,
    SRC_VISTA,
  );
}
