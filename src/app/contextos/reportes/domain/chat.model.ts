/** Modelo de la conversación (§8, §9). */

export type NombreEvento =
  | 'session'
  | 'sources'
  | 'intent'
  | 'token'
  | 'result'
  | 'done'
  | 'error';

/** Un fragmento del PDF recuperado por la búsqueda semántica y citado como [F1], [F2]… */
export interface FuenteChat {
  readonly ref: string;
  /** VUELO | RESUMEN | IMAGEN | ARCHIVOS | PAGINA */
  readonly tipo: string;
  readonly titulo: string;
  readonly pagina: number | null;
  readonly imageIndex: number | null;
  /** 1 = idéntico a la pregunta. */
  readonly similitud: number;
  readonly extracto: string;
  readonly lat: number | null;
  readonly lon: number | null;
}

export interface EventoResultado {
  /** La respuesta AUTORITATIVA. Puede diferir de la suma de los tokens. */
  readonly answer: string;
  /** `false` si el texto del modelo se descartó por contener cifras ajenas. */
  readonly verified: boolean;
  readonly fallbackReason: string | null;
  readonly intent: string | null;
  /** `SEMANTICO`: respuesta con fragmentos del PDF; `SIN_CONTEXTO`: el PDF no trata eso. */
  readonly sourceType: 'SEMANTICO' | 'SIN_CONTEXTO' | 'SQL_FACT' | 'SQL_AGGREGATE' | 'SQL_COMPARE' | 'NO_DATA';
  /** Fragmentos del PDF en los que se apoya la respuesta. */
  readonly sources?: readonly FuenteChat[];
  readonly data: unknown;
  readonly unit: string | null;
  /** El dato estaba en el reporte y NO se pudo leer. Distinto de «no hay dato». */
  readonly unreadable: boolean;
  readonly rowsConsidered: number | null;
  readonly rowsTotal: number | null;
  readonly notes: readonly string[];
  readonly latencyMs: number;
}

/** Un turno mostrado en pantalla. */
export interface Turno {
  readonly id: number;
  readonly rol: 'usuario' | 'asistente';
  texto: string;
  resultado?: EventoResultado;
  /** `true` mientras siguen llegando tokens. */
  enCurso?: boolean;
  error?: string;
}

/** Coordenada que el mapa puede usar para volar hasta el punto (§11.5). */
export interface PuntoDeRespuesta {
  readonly lat: number;
  readonly lon: number;
  readonly imageIndex: number;
}

/**
 * Extrae la coordenada de un resultado, si la trae.
 *
 * <p>Es lo que hace posible el requisito de bidireccionalidad: una respuesta
 * que menciona una imagen concreta debe poder llevar el mapa hasta ella. Se lee
 * de los DATOS, nunca del texto: parsear coordenadas de la prosa del modelo
 * sería confiar en que las escribió bien, que es justo lo que el sistema no
 * asume en ninguna otra parte.
 */
export function puntoDe(resultado: EventoResultado | undefined): PuntoDeRespuesta | null {
  if (!resultado || !Array.isArray(resultado.data) || resultado.data.length === 0) {
    return null;
  }
  const fila = resultado.data[0] as Record<string, unknown>;
  const lat = Number(fila['lat']);
  const lon = Number(fila['lon']);
  const indice = Number(fila['image_index']);

  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(indice)) {
    return null;
  }
  return { lat, lon, imageIndex: indice };
}
