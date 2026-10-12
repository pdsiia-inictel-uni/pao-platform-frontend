/**
 * Estilos que el visor envía con cada petición WMS.
 *
 * <p><strong>Por qué el estilo viaja en la petición.</strong> Un índice de
 * vegetación es una sola banda de valores entre −1 y 1; sin estilo, GeoServer lo
 * dibuja en escala de grises y un aguajal sano se ve igual de oscuro que un
 * suelo desnudo. La alternativa era crear el estilo dentro de GeoServer, pero la
 * cuenta con la que el backend publica solo tiene permiso sobre los almacenes de
 * datos —a propósito—, y ampliárselo para poder escribir estilos daría a la
 * subida anónima más alcance del que necesita. `SLD_BODY` resuelve lo mismo sin
 * tocar ese permiso ni añadir un paso manual al despliegue.
 *
 * <p>No hay riesgo de inyección: el único dato variable es el nombre de la capa,
 * que lo generó el servidor y que aquí se vuelve a comprobar contra el patrón de
 * identificador de OGC antes de incrustarlo.
 */

export type { Representacion } from '../../catalogo/domain/capa-raster.model';

/**
 * Rampa del índice de vegetación, de −1 a 1.
 *
 * <p>Es la escala habitual de NDVI: rojo para el agua y el suelo desnudo, amarillo
 * para la vegetación rala y verde para la densa. La misma lista alimenta la
 * leyenda del panel, para que lo que se ve en el mapa y lo que explica la leyenda
 * no puedan divergir.
 */
export const RAMPA_INDICE: readonly { readonly valor: number; readonly color: string }[] = [
  { valor: -1.0, color: '#A50026' },
  { valor: 0.0, color: '#D73027' },
  { valor: 0.1, color: '#F46D43' },
  { valor: 0.2, color: '#FDAE61' },
  { valor: 0.3, color: '#FEE08B' },
  { valor: 0.4, color: '#D9EF8B' },
  { valor: 0.5, color: '#A6D96A' },
  { valor: 0.6, color: '#66BD63' },
  { valor: 0.8, color: '#1A9850' },
  { valor: 1.0, color: '#006837' },
];

/** Identificador de capa OGC: `workspace:capa`, que es lo que genera el servidor. */
const NOMBRE_DE_CAPA = /^[A-Za-z][A-Za-z0-9_-]*(:[A-Za-z][A-Za-z0-9_-]*)?$/;

/**
 * SLD que pinta un índice de vegetación con la rampa.
 *
 * <p>Los dos tramos transparentes de los extremos no son adorno: un GeoTIFF de
 * NDVI marca el «sin dato» con un valor imposible —−9999 o el mínimo de
 * float32—, y sin ellos ese relleno se pintaría del color del primer tramo, es
 * decir, como si fuera agua. Con la rampa abierta en transparente por los dos
 * lados, lo que no es un índice no se dibuja.
 *
 * @returns el SLD, o `null` si el nombre de capa no es un identificador válido
 */
export function sldDeIndice(capaWms: string): string | null {
  if (!NOMBRE_DE_CAPA.test(capaWms)) {
    return null;
  }
  const tramos = [
    '<ColorMapEntry color="#000000" quantity="-1.0001" opacity="0"/>',
    ...RAMPA_INDICE.map(
      (t) => `<ColorMapEntry color="${t.color}" quantity="${t.valor}" opacity="1"/>`,
    ),
    '<ColorMapEntry color="#000000" quantity="1.0001" opacity="0"/>',
  ].join('');

  return (
    '<StyledLayerDescriptor version="1.0.0"' +
    ' xmlns="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc">' +
    `<NamedLayer><Name>${capaWms}</Name><UserStyle><FeatureTypeStyle><Rule>` +
    '<RasterSymbolizer><Opacity>1</Opacity>' +
    `<ColorMap type="ramp">${tramos}</ColorMap>` +
    '</RasterSymbolizer></Rule></FeatureTypeStyle></UserStyle></NamedLayer>' +
    '</StyledLayerDescriptor>'
  );
}

/**
 * Color de la rampa para un valor concreto, interpolando entre tramos.
 *
 * <p>Lo usa el panel de píxel para acompañar el número con el color con el que
 * ese punto está pintado en el mapa.
 */
export function colorDeIndice(valor: number): string {
  if (!Number.isFinite(valor) || valor < -1 || valor > 1) {
    return '#94A3B8';
  }
  const siguiente = RAMPA_INDICE.findIndex((t) => valor <= t.valor);
  if (siguiente <= 0) {
    return RAMPA_INDICE[0].color;
  }
  const previo = RAMPA_INDICE[siguiente - 1];
  const posterior = RAMPA_INDICE[siguiente];
  const fraccion = (valor - previo.valor) / (posterior.valor - previo.valor);
  return mezclar(previo.color, posterior.color, fraccion);
}

function mezclar(desde: string, hasta: string, fraccion: number): string {
  const a = componentes(desde);
  const b = componentes(hasta);
  const mezcla = a.map((componente, i) => Math.round(componente + (b[i] - componente) * fraccion));
  return '#' + mezcla.map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function componentes(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}
