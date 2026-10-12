/**
 * El proyecto: la carpeta de trabajo del usuario.
 *
 * <p>Agrupa todo lo de una zona —sus vuelos, sus reportes y sus ortofotos— y es
 * la única unidad que se nombra y se elige. El vuelo existe por debajo pero se
 * deduce del propio PDF, así que el usuario no lo escribe nunca.
 */
import { Representacion, TipoProducto } from '../../catalogo/domain/capa-raster.model';

export interface Proyecto {
  readonly id: number;
  readonly slug: string;
  readonly nombre: string;
  readonly descripcion: string | null;
  readonly creadoEn: string | null;
  readonly vuelos: number;
  readonly conReporte: number;
  readonly ortofotos: number;
}

export interface CrearProyecto {
  readonly nombre: string;
  readonly descripcion?: string;
}

/** Resultado de subir el reporte, la ortofoto, o ambos a la vez. */
export interface CargaProyecto {
  readonly vueloId: number | null;
  readonly codigoVuelo: string | null;
  readonly vueloCreado: boolean;
  readonly reporte: {
    readonly reporteId: string;
    readonly estado: string;
    readonly tamanoBytes: number;
    readonly imagenes: number | null;
    readonly archivoAnteriorArchivado: string | null;
  } | null;
  readonly ortofoto: {
    readonly slug: string;
    readonly titulo: string | null;
    readonly avisos: readonly string[];
  } | null;
  readonly avisos: readonly string[];
}

/** Resumen de una línea para la lista de proyectos. */
export function resumirContenido(p: Proyecto): string {
  if (p.vuelos === 0 && p.ortofotos === 0) {
    return 'vacío';
  }
  const partes: string[] = [];
  if (p.vuelos > 0) {
    partes.push(`${p.vuelos} vuelo${p.vuelos === 1 ? '' : 's'}`);
  }
  if (p.conReporte > 0) {
    partes.push(`${p.conReporte} con reporte`);
  }
  if (p.ortofotos > 0) {
    partes.push(`${p.ortofotos} ortofoto${p.ortofotos === 1 ? '' : 's'}`);
  }
  return partes.join(' · ');
}

/**
 * Una ortofoto del proyecto, ya lista para montarse como capa.
 *
 * <p>Misma forma que `CapaResumen` del catálogo a propósito: el visor las monta
 * con el mismo código y sin una rama condicional que las distinga.
 */
export interface Ortofoto {
  readonly slug: string;
  readonly titulo: string;
  readonly wmsLayer: string;
  readonly sridNativo: number;
  readonly extension: {
    readonly minLon: number;
    readonly minLat: number;
    readonly maxLon: number;
    readonly maxLat: number;
  };
  readonly gsdCm: number | null;
  readonly fechaCaptura: string | null;
  /** Vuelo al que pertenece. Es lo que permite decir de qué campaña es. */
  readonly vueloId: number | null;
  readonly codigoVuelo: string | null;

  /** Qué representa la capa; decide su ícono y su leyenda. */
  readonly tipoProducto: TipoProducto;
  readonly etiquetaTipo: string;
  /** Cómo se pinta: tal cual o con la rampa del índice. */
  readonly representacion: Representacion;
  readonly bandas: number;
  readonly tipoDato: string;
}

/**
 * Ficha del proyecto: dónde está, qué tiene y si hay chat.
 *
 * <p>Es lo que sustituye al chat cuando el proyecto solo tiene imágenes: se lee
 * sin preguntar nada, y dice explícitamente qué falta para que haya chat.
 */
export interface ResumenProyecto {
  readonly proyectoId: number;
  readonly nombre: string;
  readonly ubicacion: {
    readonly departamentos: readonly string[];
    readonly provincias: readonly string[];
    readonly descripcion: string;
    readonly centroLon: number;
    readonly centroLat: number;
    /** `CAPAS` o `REPORTE`: de dónde sale el área situada. */
    readonly origen: string;
    readonly fuente: string;
  } | null;
  readonly extension: {
    readonly minLon: number;
    readonly minLat: number;
    readonly maxLon: number;
    readonly maxLat: number;
  } | null;
  readonly superficieHa: number | null;
  readonly capas: number;
  readonly capasPorTipo: readonly {
    readonly tipo: TipoProducto;
    readonly etiqueta: string;
    readonly cantidad: number;
  }[];
  readonly resolucionCm: number | null;
  readonly vuelos: number;
  readonly reportesListos: number;
  readonly reportesEnProceso: number;
  readonly reportesFallidos: number;
  readonly chat: EstadoChat;
  readonly texto: string;
}

export type EstadoDelChat =
  | 'DISPONIBLE'
  | 'PROCESANDO'
  | 'SIN_REPORTE'
  | 'ERROR'
  | 'NO_DISPONIBLE';

export interface EstadoChat {
  readonly estado: EstadoDelChat;
  readonly disponible: boolean;
  readonly mensaje: string;
}

/** El mismo resumen en prosa, redactado por el modelo local si supera la verificación. */
export interface NarrativaProyecto {
  readonly texto: string;
  /** `MODELO` o `SISTEMA`. */
  readonly autor: string;
  readonly verificada: boolean;
  readonly motivo: string | null;
}

/**
 * Vista previa de un reporte PDF todavía NO confirmado.
 *
 * <p>El servidor lo guarda en una zona de espera y lo lee entero, pero no
 * registra nada: ni vuelo, ni datos, ni índice. Solo al confirmar pasa a ser el
 * reporte del vuelo y, cuando termina de procesarse, se activa el chat.
 */
export interface PreviaReporte {
  readonly token: string;
  readonly nombreArchivo: string;
  readonly tamanoBytes: number;
  readonly creadaEn: string;
  readonly expiraEn: string;
  readonly paginas: number;
  readonly plantilla: string | null;
  readonly generadoEn: string | null;
  readonly vuelo: {
    readonly codigo: string;
    readonly zona: string | null;
    readonly version: string | null;
    readonly fechaCaptura: string | null;
    readonly carpetaOrigen: string | null;
    /** El vuelo ya existe en el proyecto. */
    readonly existe: boolean;
    readonly vueloId: number | null;
    /** Ya tiene reporte: confirmar lo sustituye (el anterior se archiva). */
    readonly tieneReporte: boolean;
  };
  readonly imagenes: {
    readonly total: number;
    readonly ok: number;
    readonly fallo: number;
    readonly pendientes: number;
  };
  readonly hechos: readonly {
    readonly clave: string;
    readonly etiqueta: string;
    readonly valor: string | null;
    readonly unidad: string | null;
    /** `false`: el dato venía corrupto en el PDF y NO se reconstruye. */
    readonly legible: boolean;
    readonly textoOriginal: string | null;
  }[];
  readonly archivos: Record<string, string>;
  readonly advertencias: readonly { readonly codigo: string; readonly mensaje: string }[];
  /** Qué pasará al confirmar (vuelo nuevo, reporte sustituido…). */
  readonly avisos: readonly string[];
}
