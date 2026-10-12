import TileLayer from 'ol/layer/Tile';
import { transformExtent } from 'ol/proj';
import TileWMS from 'ol/source/TileWMS';
import XYZ from 'ol/source/XYZ';
import type { Extent } from 'ol/extent';

import { environment } from '../../../../environments/environment';
import { CapaResumen, Extension } from '../../catalogo/domain/capa-raster.model';
import { MAPA_BASE_SATELITAL } from './mapa-base.config';
import { sldDeIndice } from './estilos-wms';
import { crearCargadorConRespaldo } from './teselas-con-respaldo';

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

/** Capa de fondo: la imagen satelital de `mapa-base.config.ts` (ADR-02). */
export function crearCapaBase(): TileLayer<XYZ> {
  return new TileLayer({
    source: new XYZ({
      url: MAPA_BASE_SATELITAL.url,
      // Sin atribución no se pueden usar estas teselas: Esri la pide en sus
      // términos de uso. OpenLayers la pinta en el control de atribución.
      attributions: MAPA_BASE_SATELITAL.atribucion,
      maxZoom: MAPA_BASE_SATELITAL.maxZoom,
      crossOrigin: 'anonymous',
      // Donde Esri no tiene detalle, amplía el nivel inferior en lugar de pintar
      // la tesela «Map data not yet available» alrededor de la ortofoto.
      tileLoadFunction: crearCargadorConRespaldo(
        MAPA_BASE_SATELITAL.url,
        MAPA_BASE_SATELITAL.nivelesDeRespaldo,
      ),
    }),
  });
}

/**
 * Capa ráster de una ortofoto, servida por WMS a través del proxy.
 *
 * <p>Tres parámetros son la diferencia entre ver la ortofoto y ver un rectángulo
 * negro:
 * <ul>
 *   <li><b>FORMAT=image/png</b> — JPEG no tiene canal alfa, y aquí la
 *       transparencia es un requisito.</li>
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
  const params: Record<string, unknown> = {
    LAYERS: capa.wmsLayer,
    VERSION: environment.geoserver.version,
    FORMAT: 'image/png',
    TRANSPARENT: true,
    TILED: true,
  };

  // Un índice de vegetación es UNA banda de valores entre −1 y 1: sin estilo,
  // GeoServer lo dibuja en escala de grises y un aguajal sano se ve igual que un
  // suelo desnudo. El estilo viaja en la petición (ver `estilos-wms.ts`).
  if (capa.representacion === 'RAMPA_INDICE') {
    const sld = sldDeIndice(capa.wmsLayer);
    if (sld) {
      params['SLD_BODY'] = sld;
      // Y SIN TILED. Ese parámetro es una invitación a que GeoServer sirva la
      // tesela desde su caché (integración directa de GeoWebCache), y una tesela
      // cacheada se generó con el estilo POR DEFECTO: la petición lleva el
      // estilo, la respuesta llega en escala de grises y nada lo delata. El
      // coste de no cachear es despreciable frente a publicar un índice que se
      // lee mal.
      delete params['TILED'];
    }
  }

  return new TileLayer({
    source: new TileWMS({
      url: environment.geoserver.wmsUrl,
      params,
      serverType: 'geoserver',
      crossOrigin: 'anonymous',
      // Sin desvanecido entre niveles: en un ráster de análisis, mezclar dos
      // resoluciones durante la transición muestra colores que no existen.
      transition: 0,
    }),
    // Acota las peticiones al área real de la ortofoto: fuera de ella no se
    // pide una sola tesela.
    extent: extensionAVista(capa.extension),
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
