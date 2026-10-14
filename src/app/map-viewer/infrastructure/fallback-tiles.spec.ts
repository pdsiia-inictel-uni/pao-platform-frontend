import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type Tile from 'ol/Tile';
import TileState from 'ol/TileState';

import {
  ancestorOf,
  createFallbackTileLoader,
  firstLevelToRequest,
  tileUrl,
  wrapX,
} from './fallback-tiles';

const TEMPLATE = 'https://tiles.test/tile/{z}/{y}/{x}?blankTile=false';

/**
 * z19 tile over Parinari. A real case: there Esri has imagery up to z17 and
 * answers 404 at z18 and z19 with `blankTile=false`.
 */
const PARINARI_Z19 = { z: 19, x: 153655, y: 268871 };

describe('geometry of the ancestor tile', () => {

  it('with zero levels it is the tile itself', () => {
    expect(ancestorOf(17, 38413, 67217, 0))
      .toEqual({ z: 17, x: 38413, y: 67217, scale: 1, column: 0, row: 0 });
  });

  it('one level up, each tile takes a quadrant', () => {
    expect(ancestorOf(18, 10, 7, 1)).toEqual({ z: 17, x: 5, y: 3, scale: 2, column: 0, row: 1 });
    expect(ancestorOf(18, 11, 6, 1)).toEqual({ z: 17, x: 5, y: 3, scale: 2, column: 1, row: 0 });
  });

  it('two levels up, the tile is a sixteenth of the ancestor', () => {
    const { z, x, y } = PARINARI_Z19;
    expect(ancestorOf(z, x, y, 2))
      .toEqual({ z: 17, x: 38413, y: 67217, scale: 4, column: 3, row: 3 });
  });

  it('normalizes the column of a repeated world', () => {
    expect(wrapX(2, -1)).toBe(3);
    expect(wrapX(2, 4)).toBe(0);
    expect(wrapX(19, 153655)).toBe(153655);
  });

  it('honours the z/y/x order of Esri when building the URL', () => {
    expect(tileUrl(TEMPLATE, 17, 38413, 67217))
      .toBe('https://tiles.test/tile/17/67217/38413?blankTile=false');
  });
});

describe('first level worth requesting', () => {
  const { z, x, y } = PARINARI_Z19;

  it('without known missing tiles, it starts with the tile itself', () => {
    expect(firstLevelToRequest(z, x, y, new Set(), 5)).toBe(0);
  });

  it('if an ancestor is already missing, it jumps over it', () => {
    expect(firstLevelToRequest(z, x, y, new Set(['18/76827/134435']), 5)).toBe(2);
  });
});

describe('loading with fallback', () => {
  let requested: string[];
  let hasImage: (level: number) => boolean;
  let drawImage: ReturnType<typeof vi.fn>;

  /** `<img>` that resolves according to `hasImage`, without network. */
  class FakeImage {
    crossOrigin: string | null = null;
    naturalWidth = 256;
    naturalHeight = 256;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;

    set src(url: string) {
      requested.push(url);
      const level = Number(/\/tile\/(\d+)\//.exec(url)?.[1]);
      queueMicrotask(() => (hasImage(level) ? this.onload?.() : this.onerror?.()));
    }
  }

  function fakeTile(z: number, x: number, y: number) {
    let state = TileState.LOADING;
    const tile = {
      image: null as unknown,
      getTileCoord: () => [z, x, y],
      getState: () => state,
      setState: (next: number) => { state = next; },
      setImage: (image: unknown) => { tile.image = image; state = TileState.LOADED; },
    };
    return tile;
  }

  async function load(loader: (tile: Tile) => void, tile: ReturnType<typeof fakeTile>) {
    loader(tile as unknown as Tile);
    await vi.waitFor(() => expect(tile.getState()).not.toBe(TileState.LOADING));
  }

  beforeEach(() => {
    requested = [];
    drawImage = vi.fn();
    vi.stubGlobal('Image', FakeImage);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as never);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('where there is imagery, it uses it as is and crops nothing', async () => {
    hasImage = () => true;
    const tile = fakeTile(17, 38413, 67217);

    await load(createFallbackTileLoader(TEMPLATE, 5), tile);

    expect(requested).toEqual([tileUrl(TEMPLATE, 17, 38413, 67217)]);
    expect(tile.image).toBeInstanceOf(FakeImage);
    expect(drawImage).not.toHaveBeenCalled();
  });

  it('where Esri has no imagery, it enlarges the quadrant of the available level', async () => {
    hasImage = (level) => level <= 17;
    const { z, x, y } = PARINARI_Z19;
    const tile = fakeTile(z, x, y);

    await load(createFallbackTileLoader(TEMPLATE, 5), tile);

    expect(requested).toEqual([
      tileUrl(TEMPLATE, 19, 153655, 268871),
      tileUrl(TEMPLATE, 18, 76827, 134435),
      tileUrl(TEMPLATE, 17, 38413, 67217),
    ]);
    expect(tile.getState()).toBe(TileState.LOADED);
    expect(tile.image).toBeInstanceOf(HTMLCanvasElement);
    // Quadrant (3, 3) of 64 px of the z17 tile, brought to 256 px.
    expect(drawImage).toHaveBeenCalledWith(expect.any(FakeImage), 192, 192, 64, 64, 0, 0, 256, 256);
  });

  it('does not request again the tiles it knows are missing', async () => {
    hasImage = (level) => level <= 17;
    const loader = createFallbackTileLoader(TEMPLATE, 5);
    const { z, x, y } = PARINARI_Z19;

    await load(loader, fakeTile(z, x, y));
    requested = [];
    // Neighbour with the same ancestor at z18, which already gave 404.
    await load(loader, fakeTile(z, x - 1, y - 1));

    expect(requested).toEqual([tileUrl(TEMPLATE, 17, 38413, 67217)]);
  });

  it('without imagery at any allowed level, the tile ends in error', async () => {
    hasImage = () => false;
    const { z, x, y } = PARINARI_Z19;
    const tile = fakeTile(z, x, y);

    await load(createFallbackTileLoader(TEMPLATE, 2), tile);

    expect(requested).toHaveLength(3);
    expect(tile.getState()).toBe(TileState.ERROR);
  });
});
