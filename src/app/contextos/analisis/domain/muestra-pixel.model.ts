/**
 * Modelos de la Muestra de Píxel — el resultado de la Consulta de Píxel.
 *
 * <p>Refleja literalmente el DTO del backend (`MuestraPixelResponse`).
 */

export interface ValorBanda {
  /** Nombre literal de GeoServer: RED_BAND, GREEN_BAND, BLUE_BAND, ALPHA_BAND. */
  readonly nombre: string;
  /** Intensidad en [0, 255]. */
  readonly valor: number;
}

export interface ColorMuestra {
  readonly hex: string;
  readonly rgb: string;
}

export interface CoordenadaWgs84 {
  readonly lon: number;
  readonly lat: number;
}

export interface CoordenadaUtm {
  /** Designación de campo: "18S" = zona 18, hemisferio sur. */
  readonly zona: string;
  readonly este: number;
  readonly norte: number;
  readonly epsg: number;
}

export interface Coordenadas {
  readonly wgs84: CoordenadaWgs84;
  readonly utm: CoordenadaUtm;
}

/**
 * `GET /api/v1/capas/{slug}/pixel?lon=&lat=`
 *
 * <p>`sinDato: true` no es un error: significa que el punto cae fuera de la
 * ortofoto o sobre un píxel con ALPHA_BAND = 0. En ese caso `color` es nulo y
 * `bandas` viene vacío, y la interfaz debe decirlo con esas palabras en vez de
 * mostrar un color negro que parecería una medición.
 */
export interface MuestraPixel {
  readonly slug: string;
  readonly coordenada: Coordenadas;
  readonly sinDato: boolean;
  readonly bandas: readonly ValorBanda[];
  readonly color: ColorMuestra | null;
  readonly consultadoEn: string;
}
