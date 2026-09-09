/**
 * Proyección WGS84 → UTM y formato de coordenadas.
 *
 * <p>Portado del frontend guía (`map.component.ts`, `latLonToUTM`/`getUtmZone`)
 * y equivalente línea por línea al `ConversorUtm` del backend.
 *
 * <p>Por qué esto y no proj4: el visor solo necesita UTM para la lectura en vivo
 * bajo el cursor —la reproyección de las capas la hace GeoServer (ADR-05)—, así
 * que una librería de proyecciones completa sería ~40 kB para una fórmula de
 * cuarenta líneas. Más importante: al compartir algoritmo con el backend, la
 * coordenada que se ve moviendo el ratón y la que devuelve la consulta de píxel
 * coinciden exactamente. Con dos implementaciones distintas diferirían en los
 * últimos decimales, y esa discrepancia es de las que hacen desconfiar del
 * sistema entero.
 */

const A = 6_378_137.0;            // semieje mayor WGS84 (m)
const F = 1 / 298.257223563;      // achatamiento
const K0 = 0.9996;                // factor de escala en el meridiano central
const FALSO_ESTE = 500_000.0;
const FALSO_NORTE_SUR = 10_000_000.0;

export interface CoordenadaUtmCalculada {
  readonly zona: number;
  readonly hemisferioSur: boolean;
  readonly este: number;
  readonly norte: number;
  /** Designación de campo: "18S". */
  readonly designacion: string;
  readonly epsg: number;
}

/** Zona UTM correspondiente a una longitud. El borde +180 pertenece a la zona 60. */
export function zonaUtmDe(longitud: number): number {
  const zona = Math.floor((longitud + 180) / 6) + 1;
  return Math.min(60, Math.max(1, zona));
}

export function convertirAUtm(longitud: number, latitud: number): CoordenadaUtmCalculada {
  const zona = zonaUtmDe(longitud);
  const lambda0 = (((zona - 1) * 6 - 180 + 3) * Math.PI) / 180;

  const phi = (latitud * Math.PI) / 180;
  const lambda = (longitud * Math.PI) / 180;

  const e = Math.sqrt(F * (2 - F));
  const e2 = e * e;
  const n = A / Math.sqrt(1 - Math.pow(e * Math.sin(phi), 2));
  const t = Math.pow(Math.tan(phi), 2);
  const c = Math.pow(e * Math.cos(phi), 2) / (1 - e2);
  const a = Math.cos(phi) * (lambda - lambda0);

  const m =
    A *
    ((1 - e2 / 4 - (3 * Math.pow(e, 4)) / 64 - (5 * Math.pow(e, 6)) / 256) * phi -
      ((3 * e2) / 8 + (3 * Math.pow(e, 4)) / 32 + (45 * Math.pow(e, 6)) / 1024) * Math.sin(2 * phi) +
      ((15 * Math.pow(e, 4)) / 256 + (45 * Math.pow(e, 6)) / 1024) * Math.sin(4 * phi) -
      ((35 * Math.pow(e, 6)) / 3072) * Math.sin(6 * phi));

  const este =
    K0 *
      n *
      (a +
        ((1 - t + c) * Math.pow(a, 3)) / 6 +
        ((5 - 18 * t + t * t + 72 * c) * Math.pow(a, 5)) / 120) +
    FALSO_ESTE;

  let norte =
    K0 *
    (m +
      n *
        Math.tan(phi) *
        (Math.pow(a, 2) / 2 +
          ((5 - t + 9 * c + 4 * c * c) * Math.pow(a, 4)) / 24 +
          ((61 - 58 * t + t * t + 600 * c) * Math.pow(a, 6)) / 720));

  const hemisferioSur = latitud < 0;
  if (hemisferioSur) {
    norte += FALSO_NORTE_SUR;
  }

  return {
    zona,
    hemisferioSur,
    este,
    norte,
    designacion: `${zona}${hemisferioSur ? 'S' : 'N'}`,
    epsg: (hemisferioSur ? 32700 : 32600) + zona,
  };
}

// ── Formato de presentación ──────────────────────────────────────────────────

/** Grados decimales con 6 decimales (~11 cm de resolución). */
export function formatearGrados(valor: number): string {
  return valor.toFixed(6);
}

/** Metros con separador de millares y 2 decimales. */
export function formatearMetros(valor: number): string {
  return valor.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Distancia legible: metros por debajo del kilómetro, kilómetros por encima. */
export function formatearDistancia(metros: number): string {
  if (metros < 1000) {
    return `${metros.toFixed(2)} m`;
  }
  return `${(metros / 1000).toFixed(3)} km`;
}

/**
 * Superficie legible. Por debajo de una hectárea se muestra en metros
 * cuadrados; a partir de ahí en hectáreas, que es la unidad del dominio.
 */
export function formatearSuperficie(metrosCuadrados: number): string {
  if (metrosCuadrados < 10_000) {
    return `${metrosCuadrados.toFixed(2)} m²`;
  }
  return `${(metrosCuadrados / 10_000).toFixed(4)} ha`;
}
