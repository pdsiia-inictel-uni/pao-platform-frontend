import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type Tile from 'ol/Tile';
import TileState from 'ol/TileState';

import {
  antepasadoDe,
  crearCargadorConRespaldo,
  envolverX,
  primerNivelAPedir,
  urlDeTesela,
} from './teselas-con-respaldo';

const PLANTILLA = 'https://teselas.test/tile/{z}/{y}/{x}?blankTile=false';

/**
 * Tesela z19 sobre Parinari. Es un caso real: ahí Esri tiene imagen hasta z17 y
 * responde 404 en z18 y z19 con `blankTile=false`.
 */
const PARINARI_Z19 = { z: 19, x: 153655, y: 268871 };

describe('geometría de la tesela antepasada', () => {

  it('con cero niveles es la propia tesela', () => {
    expect(antepasadoDe(17, 38413, 67217, 0))
      .toEqual({ z: 17, x: 38413, y: 67217, escala: 1, columna: 0, fila: 0 });
  });

  it('un nivel arriba, cada tesela ocupa un cuadrante', () => {
    expect(antepasadoDe(18, 10, 7, 1)).toEqual({ z: 17, x: 5, y: 3, escala: 2, columna: 0, fila: 1 });
    expect(antepasadoDe(18, 11, 6, 1)).toEqual({ z: 17, x: 5, y: 3, escala: 2, columna: 1, fila: 0 });
  });

  it('dos niveles arriba, la tesela es un dieciseisavo de la antepasada', () => {
    const { z, x, y } = PARINARI_Z19;
    expect(antepasadoDe(z, x, y, 2))
      .toEqual({ z: 17, x: 38413, y: 67217, escala: 4, columna: 3, fila: 3 });
  });

  it('normaliza la columna de un mundo repetido', () => {
    expect(envolverX(2, -1)).toBe(3);
    expect(envolverX(2, 4)).toBe(0);
    expect(envolverX(19, 153655)).toBe(153655);
  });

  it('respeta el orden z/y/x de Esri al construir la URL', () => {
    expect(urlDeTesela(PLANTILLA, 17, 38413, 67217))
      .toBe('https://teselas.test/tile/17/67217/38413?blankTile=false');
  });
});

describe('primer nivel que merece la pena pedir', () => {
  const { z, x, y } = PARINARI_Z19;

  it('sin ausencias conocidas, empieza por la propia tesela', () => {
    expect(primerNivelAPedir(z, x, y, new Set(), 5)).toBe(0);
  });

  it('si ya falta un antepasado, salta por encima de él', () => {
    expect(primerNivelAPedir(z, x, y, new Set(['18/76827/134435']), 5)).toBe(2);
  });
});

describe('carga con respaldo', () => {
  let pedidas: string[];
  let hayImagen: (nivel: number) => boolean;
  let drawImage: ReturnType<typeof vi.fn>;

  /** `<img>` que resuelve según `hayImagen`, sin red. */
  class ImagenFalsa {
    crossOrigin: string | null = null;
    naturalWidth = 256;
    naturalHeight = 256;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;

    set src(url: string) {
      pedidas.push(url);
      const nivel = Number(/\/tile\/(\d+)\//.exec(url)?.[1]);
      queueMicrotask(() => (hayImagen(nivel) ? this.onload?.() : this.onerror?.()));
    }
  }

  function teselaFalsa(z: number, x: number, y: number) {
    let estado = TileState.LOADING;
    const tesela = {
      imagen: null as unknown,
      getTileCoord: () => [z, x, y],
      getState: () => estado,
      setState: (nuevo: number) => { estado = nuevo; },
      setImage: (imagen: unknown) => { tesela.imagen = imagen; estado = TileState.LOADED; },
    };
    return tesela;
  }

  async function cargar(cargador: (tile: Tile) => void, tesela: ReturnType<typeof teselaFalsa>) {
    cargador(tesela as unknown as Tile);
    await vi.waitFor(() => expect(tesela.getState()).not.toBe(TileState.LOADING));
  }

  beforeEach(() => {
    pedidas = [];
    drawImage = vi.fn();
    vi.stubGlobal('Image', ImagenFalsa);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as never);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('donde hay imagen, la usa tal cual y no recorta nada', async () => {
    hayImagen = () => true;
    const tesela = teselaFalsa(17, 38413, 67217);

    await cargar(crearCargadorConRespaldo(PLANTILLA, 5), tesela);

    expect(pedidas).toEqual([urlDeTesela(PLANTILLA, 17, 38413, 67217)]);
    expect(tesela.imagen).toBeInstanceOf(ImagenFalsa);
    expect(drawImage).not.toHaveBeenCalled();
  });

  it('donde Esri no tiene imagen, amplía el cuadrante del nivel disponible', async () => {
    hayImagen = (nivel) => nivel <= 17;
    const { z, x, y } = PARINARI_Z19;
    const tesela = teselaFalsa(z, x, y);

    await cargar(crearCargadorConRespaldo(PLANTILLA, 5), tesela);

    expect(pedidas).toEqual([
      urlDeTesela(PLANTILLA, 19, 153655, 268871),
      urlDeTesela(PLANTILLA, 18, 76827, 134435),
      urlDeTesela(PLANTILLA, 17, 38413, 67217),
    ]);
    expect(tesela.getState()).toBe(TileState.LOADED);
    expect(tesela.imagen).toBeInstanceOf(HTMLCanvasElement);
    // Cuadrante (3, 3) de 64 px de la tesela z17, llevado a 256 px.
    expect(drawImage).toHaveBeenCalledWith(expect.any(ImagenFalsa), 192, 192, 64, 64, 0, 0, 256, 256);
  });

  it('no vuelve a pedir las teselas que ya sabe que faltan', async () => {
    hayImagen = (nivel) => nivel <= 17;
    const cargador = crearCargadorConRespaldo(PLANTILLA, 5);
    const { z, x, y } = PARINARI_Z19;

    await cargar(cargador, teselaFalsa(z, x, y));
    pedidas = [];
    // Vecina con el mismo antepasado en z18, que ya dio 404.
    await cargar(cargador, teselaFalsa(z, x - 1, y - 1));

    expect(pedidas).toEqual([urlDeTesela(PLANTILLA, 17, 38413, 67217)]);
  });

  it('sin imagen en ningún nivel permitido, la tesela queda en error', async () => {
    hayImagen = () => false;
    const { z, x, y } = PARINARI_Z19;
    const tesela = teselaFalsa(z, x, y);

    await cargar(crearCargadorConRespaldo(PLANTILLA, 2), tesela);

    expect(pedidas).toHaveLength(3);
    expect(tesela.getState()).toBe(TileState.ERROR);
  });
});
