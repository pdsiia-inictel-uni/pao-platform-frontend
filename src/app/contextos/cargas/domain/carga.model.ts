import { CapaResumen } from '../../catalogo/domain/capa-raster.model';

/**
 * Modelos de la Carga (fase 5).
 *
 * <p>Una carga NO es una capa del catálogo: no la ve nadie más y solo quien la
 * subió puede eliminarla. Pero **contiene** una {@link CapaResumen} idéntica a
 * las del catálogo, y por eso todo lo construido en las fases anteriores —el
 * visor, el ajuste a la extensión, la consulta de píxel— funciona sobre ella sin
 * traducir nada.
 *
 * <p><strong>Una carga no caduca.</strong> Permanece publicada hasta que alguien
 * la borra explícitamente, y ese borrado la retira a la vez de GeoServer, del
 * disco y de la base de datos. De ahí que el token de borrado sea la única forma
 * de recuperar el espacio: ver {@link CargaAceptada#tokenBorrado}.
 */

/** Respuesta de `POST /api/v1/cargas`. */
export interface CargaAceptada {
  /** Exactamente la misma forma que una entrada del catálogo. */
  readonly capa: CapaResumen;
  readonly bandas: readonly string[];

  /**
   * Se entrega UNA SOLA VEZ y no se puede recuperar.
   *
   * <p>Es la capacidad que permite eliminar la carga y, al no haber caducidad,
   * la ÚNICA. Perderlo deja la ortofoto publicada de forma indefinida sin que
   * quien la subió pueda retirarla; por eso se conserva en `localStorage` y no
   * en `sessionStorage` (ver {@code CargasSesionStore}).
   */
  readonly tokenBorrado: string;

  /**
   * Advertencias que NO impidieron publicar: ortofoto sin canal alfa, área
   * fuera del Perú, resolución desconocida. Se muestran, no se tratan como
   * errores.
   */
  readonly avisos: readonly string[];
}

/**
 * Entrada de la lista «Mis cargas», tal como se guarda en el navegador.
 *
 * <p>Es lo mismo que devolvió el servidor más el token. El servidor no puede
 * reconstruir esta lista —no sabe quién subió qué, porque no hay sesiones— así
 * que vive necesariamente en el cliente.
 */
export interface CargaEnSesion {
  readonly capa: CapaResumen;
  readonly tokenBorrado: string;
}

/**
 * Reglas que publica el servidor (`GET /api/v1/cargas/restricciones`).
 *
 * <p>El requisito pide que el tamaño máximo sea configurable por variable de
 * entorno, y una aplicación Angular no las lee en ejecución. Pidiéndoselas al
 * backend, la validación del navegador no puede quedarse desfasada respecto a
 * la del servidor: es la misma cifra, no una copia.
 */
export interface RestriccionesDeCarga {
  readonly tamanoMaximoBytes: number;
  readonly tamanoMaximoMb: number;
  readonly megapixelesMaximos: number;
  readonly extensionesPermitidas: readonly string[];
  readonly tiposMimePermitidos: readonly string[];
  readonly maxCargasSimultaneas: number;
}

/** Progreso de una subida en curso. */
export interface ProgresoCarga {
  readonly porcentaje: number;
  /** Texto de estado ya redactado para mostrar. */
  readonly estado: string;
  /** Presente solo en el evento final. */
  readonly resultado?: CargaAceptada;
}
