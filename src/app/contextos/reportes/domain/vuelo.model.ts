/**
 * Modelo del contexto Reportes.
 *
 * <p>Espeja el contrato del backend. Los nombres llegan en inglés desde el
 * esquema `rag` y se conservan tal cual: renombrarlos aquí crearía un
 * segundo vocabulario para las mismas cosas y una traducción más que mantener.
 */

/** Estado del procesamiento del reporte de un vuelo. */
export type EstadoReporte = 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';

/**
 * Estado de la indexación semántica del reporte (fragmentos + embeddings).
 *
 * <p>Separado del de la extracción: un reporte puede estar extraído (READY) y
 * todavía indexándose. El chat sobre el PDF exige las dos cosas.
 */
export type EstadoIndice = 'PENDING' | 'INDEXING' | 'READY' | 'FAILED';

/** Estado del procesamiento de UNA imagen del vuelo. */
export type EstadoImagen = 'OK' | 'FALLO' | 'PENDIENTE';

export interface Vuelo {
  readonly flightId: number;
  readonly flightCode: string;
  readonly zone: string | null;
  readonly version: string | null;
  readonly captureDate: string | null;
  /**
   * `null` significa «este vuelo aún no tiene reporte», y NO es un error: es el
   * estado normal de un vuelo recién creado. El visor lo muestra como «sin
   * reporte» en lugar de ocultarlo.
   */
  readonly reportStatus: EstadoReporte | null;
  readonly reportId: string | null;
  readonly indexStatus?: EstadoIndice | null;
  /** Lo decide el servidor: reporte extraído E indexado. */
  readonly chatDisponible?: boolean;
  readonly pageCount?: number | null;
}

/** ¿Se puede conversar sobre el PDF de este vuelo? */
export function chatListo(vuelo: Vuelo | null | undefined): boolean {
  return !!vuelo && (vuelo.chatDisponible ?? vuelo.reportStatus === 'READY');
}

/** Propiedades de cada punto del GeoJSON de resultados. */
export interface PropiedadesImagen {
  readonly image_index: number;
  readonly filename: string;
  readonly estado: EstadoImagen;
  readonly usar: boolean | null;
  /** `null` cuando el estado no es OK. Nunca 0: son cosas distintas. */
  readonly cobertura_pct: number | null;
  readonly area_m2: number | null;
  readonly arboles_count: number | null;
}

/** `2025-12-18` → `18 dic 2025`. Sin `Date`: evita el desfase de zona horaria. */
export function formatearFecha(iso: string): string {
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun',
                 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const [anio, mes, dia] = iso.split('-');
  const indice = Number(mes) - 1;
  if (!anio || indice < 0 || indice > 11) {
    return iso;
  }
  return `${Number(dia)} ${meses[indice]} ${anio}`;
}

/** Advertencia no fatal registrada durante la ingesta. */
export interface Advertencia {
  readonly codigo: string;
  readonly mensaje: string;
  readonly detalle?: Record<string, unknown>;
}

/**
 * Estado detallado del reporte de un vuelo, con sus advertencias.
 *
 * <p>Distinto de `EstadoReporte`, que es solo la etiqueta del estado. Este trae
 * además las advertencias de la ingesta, que son lo que permite avisar al
 * usuario de que subió el reporte del vuelo equivocado (§11.2).
 */
export interface DetalleReporte {
  readonly flightId: number;
  readonly flightCode: string;
  /** `null` cuando el vuelo todavía no tiene reporte. NO es un error. */
  readonly status: EstadoReporte | null;
  readonly reportId?: string;
  readonly errorCode?: string | null;
  readonly errorMessage?: string | null;
  readonly warnings?: readonly Advertencia[];
  readonly filename?: string;
  readonly pageCount?: number;
  readonly processedAt?: string;
  readonly indexStatus?: EstadoIndice | null;
  readonly indexError?: string | null;
  readonly fragmentCount?: number | null;
  readonly chatDisponible?: boolean;
  /** Qué falta para tener chat, redactado por el servidor. */
  readonly motivoChat?: string | null;
}

/** Gravedad de un hallazgo de coherencia (§11.2). */
export type Gravedad = 'CORRECTO' | 'AVISO' | 'GRAVE';

export interface Hallazgo {
  readonly codigo: string;
  readonly gravedad: Gravedad;
  readonly mensaje: string;
}

/**
 * Coherencia entre lo que el reporte declara y la ortofoto realmente publicada.
 *
 * <p>Se devuelven las tres cosas —lo declarado, lo publicado y los hallazgos— y
 * no solo el veredicto: un aviso que dice «no coinciden» sin enseñar qué se
 * comparó obliga a creérselo sin poder comprobarlo.
 */
export interface Validacion {
  readonly vueloId: number;
  readonly codigoVuelo: string | null;
  readonly declarados: Record<string, string>;
  readonly publicadas: readonly { slug: string; titulo: string }[];
  readonly hallazgos: readonly Hallazgo[];
}
