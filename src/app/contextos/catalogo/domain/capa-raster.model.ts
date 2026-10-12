/**
 * Modelos de la Capa Ráster.
 *
 * <p>Espejo exacto del lenguaje ubicuo del backend: los mismos nombres, las
 * mismas unidades. Cuando el vocabulario del cliente y el del servidor divergen,
 * la traducción acaba haciéndose de memoria en cada componente; manteniéndolos
 * alineados, leer una plantilla es leer el dominio.
 */

/** Envolvente en WGS84. */
export interface Extension {
  readonly minLon: number;
  readonly minLat: number;
  readonly maxLon: number;
  readonly maxLat: number;
}

/** Los cuatro productos que se suben al geoportal. */
export type TipoProducto =
  | 'ORTOMOSAICO'
  | 'INDICE_VEGETACION'
  | 'MAPA_CALOR'
  | 'IMAGEN_SATELITAL';

/**
 * Cómo se pinta una capa.
 *
 * <p>Lo decide el SERVIDOR a partir del tipo y de las bandas, no el visor: es la
 * misma decisión que gobierna qué se admite al subirla, y tomarla dos veces —una
 * en cada lado— es la forma segura de que acaben discrepando.
 */
export type Representacion = 'COLOR' | 'RAMPA_INDICE';

/** Entrada del catálogo: `GET /api/v1/capas`. */
export interface CapaResumen {
  readonly slug: string;
  readonly titulo: string;
  /** Identificador WMS para GetMap (`workspace:capa`). Solo para renderizar teselas. */
  readonly wmsLayer: string;
  readonly sridNativo: number;
  readonly extension: Extension;
  readonly gsdCm: number | null;
  readonly fechaCaptura: string | null;

  /** Ausente en el catálogo curado, que siempre son ortofotos en color. */
  readonly representacion?: Representacion;
  readonly tipoProducto?: TipoProducto;
  readonly etiquetaTipo?: string;
}

export interface Parcela {
  readonly codigo: string;
  readonly nombre: string | null;
  readonly superficieHa: number;
}

/** Ficha completa: `GET /api/v1/capas/{slug}`. */
export interface CapaDetalle extends CapaResumen {
  readonly descripcion: string | null;
  readonly sensor: string | null;
  readonly bandas: readonly string[];
  readonly parcelas: readonly Parcela[];
  readonly superficieTotalHa: number;
}
