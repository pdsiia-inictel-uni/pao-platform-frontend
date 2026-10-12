import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import GeoJSON from 'ol/format/GeoJSON';
import Circle from 'ol/style/Circle';
import Fill from 'ol/style/Fill';
import Stroke from 'ol/style/Stroke';
import Style from 'ol/style/Style';
import type Feature from 'ol/Feature';
import type { FeatureLike } from 'ol/Feature';

import { SRC_GEOGRAFICO, SRC_VISTA } from '../../geovisor/infrastructure/mapa.factory';
import { EstadoImagen, PropiedadesImagen } from '../domain/vuelo.model';

/**
 * Capa de resultados por imagen.
 *
 * <p>Funciones puras, como `mapa.factory.ts`: no guardan estado ni dependen del
 * framework.
 *
 * <p><strong>Lo que esta capa existe para mostrar.</strong> No es «los puntos
 * del vuelo»: es DÓNDE falló el procesamiento sobre el terreno. Las 46 imágenes
 * fallidas del reporte traen coordenada pero no traen medidas, y hasta ahora esa
 * información solo existía como un número —«46 imágenes con fallo»— del que no
 * se podía saber si los huecos estaban repartidos o concentrados en una zona.
 * Pintados, se ve de un vistazo.
 */

/** Rojo de fallo. No participa en la escala de cobertura: es una categoría aparte. */
const COLOR_FALLO = '#dc2626';
/** Ámbar de pendiente. */
const COLOR_PENDIENTE = '#d97706';

/**
 * Escala secuencial de cobertura, de menor a mayor.
 *
 * <p>Es una rampa de un solo tono (azul → verde → amarillo) y NO incluye rojo,
 * deliberadamente: el rojo significa «falló» y un valor alto de cobertura no
 * puede compartir color con un fallo. Si la escala llegara al rojo, el punto de
 * mayor cobertura del vuelo —el mejor dato que hay— se leería como un error.
 */
const ESCALA: readonly { readonly hasta: number; readonly color: string }[] = [
  { hasta: 5, color: '#2c7bb6' },
  { hasta: 10, color: '#00a6ca' },
  { hasta: 20, color: '#00ccbc' },
  { hasta: 35, color: '#90eb9d' },
  { hasta: 55, color: '#f9d057' },
  { hasta: Infinity, color: '#f2b705' },
];

export const LEYENDA = {
  cobertura: ESCALA.map((tramo, i) => ({
    color: tramo.color,
    desde: i === 0 ? 0 : ESCALA[i - 1].hasta,
    hasta: tramo.hasta === Infinity ? null : tramo.hasta,
  })),
  fallo: COLOR_FALLO,
  pendiente: COLOR_PENDIENTE,
} as const;

export function colorPorCobertura(pct: number): string {
  return (ESCALA.find((t) => pct < t.hasta) ?? ESCALA[ESCALA.length - 1]).color;
}

export function colorDeEstado(estado: EstadoImagen, cobertura: number | null): string {
  if (estado === 'FALLO') {
    return COLOR_FALLO;
  }
  if (estado === 'PENDIENTE') {
    return COLOR_PENDIENTE;
  }
  // Un OK sin cobertura no debería existir, pero si llegara, se pinta como
  // pendiente antes que elegir un color de la escala que no le corresponde.
  return cobertura === null ? COLOR_PENDIENTE : colorPorCobertura(cobertura);
}

/**
 * Estilo de un punto.
 *
 * <p>Los fallidos se dibujan MÁS GRANDES y con borde blanco grueso. Con el mismo
 * radio que los demás, 46 puntos entre 200 se pierden en la nube; y son los que
 * hay que ver. Es una jerarquía visual deliberada, no un adorno.
 */
function estiloDe(feature: FeatureLike): Style {
  const props = feature.getProperties() as PropiedadesImagen;
  const esFallo = props.estado === 'FALLO';

  return new Style({
    image: new Circle({
      radius: esFallo ? 6.5 : 5,
      fill: new Fill({ color: colorDeEstado(props.estado, props.cobertura_pct) }),
      stroke: new Stroke({ color: '#ffffff', width: esFallo ? 2 : 1.25 }),
    }),
  });
}

const CACHE_ESTILOS = new WeakMap<object, Style>();

export type CapaResultados = VectorLayer<VectorSource<Feature>>;

/**
 * Construye la capa a partir de la URL del GeoJSON.
 *
 * <p>El `VectorSource` descarga y parsea por su cuenta. `dataProjection` es
 * EPSG:4326 —GeoJSON siempre lo es— y `featureProjection` el SRC de la vista:
 * sin declarar ambos, los puntos aparecerían en el golfo de Guinea.
 */
export function crearCapaResultados(url: string): CapaResultados {
  const fuente = new VectorSource<Feature>({
    url,
    format: new GeoJSON({
      dataProjection: SRC_GEOGRAFICO,
      featureProjection: SRC_VISTA,
    }),
  });

  return new VectorLayer({
    source: fuente,
    // Los estilos se memorizan por feature: sin la caché, OpenLayers construye
    // 200 objetos Style en cada fotograma del desplazamiento.
    style: (feature) => {
      const guardado = CACHE_ESTILOS.get(feature);
      if (guardado) {
        return guardado;
      }
      const estilo = estiloDe(feature);
      CACHE_ESTILOS.set(feature, estilo);
      return estilo;
    },
    // Por encima de la ortofoto: estos puntos son la lectura, no el fondo.
    zIndex: 10,
  });
}
