import type ImageTile from 'ol/ImageTile';
import type Tile from 'ol/Tile';
import TileState from 'ol/TileState';

/**
 * Carga de teselas del mapa base con respaldo en niveles inferiores.
 *
 * <p><strong>El problema.</strong> Esri World Imagery no tiene el mismo detalle en
 * todo el mundo. Sobre los aguajales de Loreto sus imágenes llegan a z17; desde
 * z18 el servidor responde 200 con una tesela que dice «Map data not yet
 * available». Una ortofoto de dron pequeña se encuadra a z19, así que el visor la
 * mostraba rodeada de ese aviso repetido en cada tesela.
 *
 * <p><strong>La solución.</strong> Con `blankTile=false` en la URL
 * (`mapa-base.config.ts`) Esri responde 404 en lugar del aviso. Ante ese 404 se
 * pide la tesela antepasada —la del nivel inferior que la contiene—, se recorta
 * el cuadrante que le corresponde y se amplía a tamaño de tesela: el mismo
 * terreno, menos nítido, nunca un cartel.
 *
 * <p>No se resuelve con un `maxZoom` fijo: el nivel disponible cambia de un lugar
 * a otro, y cualquier tope o desperdicia detalle donde existe o deja el aviso
 * donde no.
 *
 * <p><strong>Sin tocar la CSP.</strong> Las imágenes siguen viniendo del mismo
 * servidor (`img-src`) y el recorte se hace en un canvas en memoria, sin `data:`
 * ni `blob:`. Esri sirve sus teselas con `Access-Control-Allow-Origin: *`, así
 * que el canvas no queda contaminado.
 */

/**
 * Tope de teselas ausentes recordadas. Al llenarse se vacía: es una caché de
 * peticiones ahorradas, no un dato que haya que conservar.
 */
const MAX_FALTANTES_RECORDADAS = 4096;

/** Tesela de un nivel inferior que contiene a otra. */
export interface Antepasado {
  readonly z: number;
  readonly x: number;
  readonly y: number;
  /** Teselas originales que caben por lado en la antepasada: 2^niveles. */
  readonly escala: number;
  /** Posición de la tesela original dentro de la antepasada, en teselas. */
  readonly columna: number;
  readonly fila: number;
}

/** La tesela que contiene a (z, x, y) `niveles` más arriba. Con 0, ella misma. */
export function antepasadoDe(z: number, x: number, y: number, niveles: number): Antepasado {
  const escala = 2 ** niveles;
  return {
    z: z - niveles,
    x: Math.floor(x / escala),
    y: Math.floor(y / escala),
    escala,
    columna: x % escala,
    fila: y % escala,
  };
}

/** Normaliza la columna: al repetir el mundo en horizontal, OL pide x fuera de [0, 2^z). */
export function envolverX(z: number, x: number): number {
  const n = 2 ** z;
  return ((x % n) + n) % n;
}

export function urlDeTesela(plantilla: string, z: number, x: number, y: number): string {
  return plantilla
    .replace('{z}', String(z))
    .replace('{y}', String(y))
    .replace('{x}', String(x));
}

/**
 * Primer nivel de respaldo que merece la pena pedir.
 *
 * <p>Si una tesela dio 404, todas las que caben dentro también faltan: el detalle
 * de Esri se amplía por zonas, no tesela a tesela. Saltarse esas peticiones
 * convierte tres viajes al servidor (z19, z18, z17) en uno.
 */
export function primerNivelAPedir(
  z: number,
  x: number,
  y: number,
  faltantes: ReadonlySet<string>,
  nivelesMaximos: number,
): number {
  let primero = 0;
  for (let niveles = 0; niveles <= Math.min(nivelesMaximos, z); niveles++) {
    const a = antepasadoDe(z, x, y, niveles);
    if (faltantes.has(claveDe(a.z, a.x, a.y))) {
      primero = niveles + 1;
    }
  }
  return primero;
}

/**
 * `tileLoadFunction` para una fuente XYZ cuyo servidor responde 404 donde no hay
 * imagen.
 *
 * <p>Cada llamada crea su propio registro de ausencias: vive lo que vive la capa,
 * que es lo que vive el visor.
 *
 * <p>Un `<img>` no distingue un 404 de un corte de red, así que un fallo
 * transitorio también se registra como ausencia. El efecto es acotado: esa zona
 * se ve con el nivel inferior hasta que se vuelve a abrir el visor.
 *
 * @param plantilla URL con `{z}`, `{x}` e `{y}`.
 * @param nivelesMaximos Cuántos niveles se desciende antes de dejar la tesela vacía.
 */
export function crearCargadorConRespaldo(
  plantilla: string,
  nivelesMaximos: number,
): (tile: Tile) => void {
  const faltantes = new Set<string>();

  const recordarFaltante = (clave: string): void => {
    if (faltantes.size >= MAX_FALTANTES_RECORDADAS) {
      faltantes.clear();
    }
    faltantes.add(clave);
  };

  const intentar = (tesela: ImageTile, z: number, x: number, y: number, niveles: number): void => {
    if (niveles > nivelesMaximos || niveles > z) {
      tesela.setState(TileState.ERROR);
      return;
    }
    const antepasado = antepasadoDe(z, x, y, niveles);
    const imagen = new Image();
    imagen.crossOrigin = 'anonymous';

    imagen.onload = () => {
      // La tesela pudo descartarse (un zoom rápido) mientras la imagen viajaba.
      if (tesela.getState() !== TileState.LOADING) {
        return;
      }
      const final = niveles === 0 ? imagen : ampliarCuadrante(imagen, antepasado);
      if (final) {
        tesela.setImage(final);
      } else {
        tesela.setState(TileState.ERROR);
      }
    };

    imagen.onerror = () => {
      recordarFaltante(claveDe(antepasado.z, antepasado.x, antepasado.y));
      if (tesela.getState() === TileState.LOADING) {
        intentar(tesela, z, x, y, niveles + 1);
      }
    };

    imagen.src = urlDeTesela(plantilla, antepasado.z, antepasado.x, antepasado.y);
  };

  return (tile) => {
    const tesela = tile as ImageTile;
    const [z, xSinEnvolver, y] = tesela.getTileCoord();
    const x = envolverX(z, xSinEnvolver);
    intentar(tesela, z, x, y, primerNivelAPedir(z, x, y, faltantes, nivelesMaximos));
  };
}

/** Recorta de la antepasada el cuadrante de la tesela pedida y lo lleva a tamaño completo. */
function ampliarCuadrante(imagen: HTMLImageElement, antepasado: Antepasado): HTMLCanvasElement | null {
  const ancho = imagen.naturalWidth;
  const alto = imagen.naturalHeight;
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  const contexto = lienzo.getContext('2d');
  if (!contexto) {
    return null;
  }
  const anchoRecorte = ancho / antepasado.escala;
  const altoRecorte = alto / antepasado.escala;
  contexto.drawImage(
    imagen,
    antepasado.columna * anchoRecorte,
    antepasado.fila * altoRecorte,
    anchoRecorte,
    altoRecorte,
    0,
    0,
    ancho,
    alto,
  );
  return lienzo;
}

function claveDe(z: number, x: number, y: number): string {
  return `${z}/${x}/${y}`;
}
