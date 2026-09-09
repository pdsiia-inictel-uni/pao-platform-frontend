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
