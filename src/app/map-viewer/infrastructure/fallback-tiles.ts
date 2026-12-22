import type ImageTile from 'ol/ImageTile';
import type Tile from 'ol/Tile';
import TileState from 'ol/TileState';

/** Loading of the base map tiles with fallback to lower levels. */

/** Cap of remembered missing tiles. */
const MAX_REMEMBERED_MISSING = 4096;

/** Tile of a lower level that contains another one. */
export interface Ancestor {
  readonly z: number;
  readonly x: number;
  readonly y: number;
  /** Original tiles that fit per side in the ancestor: 2^levels. */
  readonly scale: number;
  /** Position of the original tile inside the ancestor, in tiles. */
  readonly column: number;
  readonly row: number;
}

/** The tile containing (z, x, y) `levels` above. With 0, the tile itself. */
export function ancestorOf(z: number, x: number, y: number, levels: number): Ancestor {
  const scale = 2 ** levels;
  return {
    z: z - levels,
    x: Math.floor(x / scale),
    y: Math.floor(y / scale),
    scale,
    column: x % scale,
    row: y % scale,
  };
}

/** Normalizes the column: when repeating the world horizontally, OL asks for x outside [0, 2^z). */
export function wrapX(z: number, x: number): number {
  const n = 2 ** z;
  return ((x % n) + n) % n;
}

export function tileUrl(template: string, z: number, x: number, y: number): string {
  return template
    .replace('{z}', String(z))
    .replace('{y}', String(y))
    .replace('{x}', String(x));
}

/** First fallback level worth requesting. */
export function firstLevelToRequest(
  z: number,
  x: number,
  y: number,
  missing: ReadonlySet<string>,
  maxLevels: number,
): number {
  let first = 0;
  for (let levels = 0; levels <= Math.min(maxLevels, z); levels++) {
    const a = ancestorOf(z, x, y, levels);
    if (missing.has(keyOf(a.z, a.x, a.y))) {
      first = levels + 1;
    }
  }
  return first;
}

/** `tileLoadFunction` for an XYZ source whose server answers 404 where there is no imagery. */
export function createFallbackTileLoader(template: string, maxLevels: number): (tile: Tile) => void {
  const missing = new Set<string>();

  const rememberMissing = (key: string): void => {
    if (missing.size >= MAX_REMEMBERED_MISSING) {
      missing.clear();
    }
    missing.add(key);
  };

  const attempt = (tile: ImageTile, z: number, x: number, y: number, levels: number): void => {
    if (levels > maxLevels || levels > z) {
      tile.setState(TileState.ERROR);
      return;
    }
    const ancestor = ancestorOf(z, x, y, levels);
    const image = new Image();
    image.crossOrigin = 'anonymous';

    image.onload = () => {
      // The tile may have been discarded (a quick zoom) while the image travelled.
      if (tile.getState() !== TileState.LOADING) {
        return;
      }
      const result = levels === 0 ? image : enlargeQuadrant(image, ancestor);
      if (result) {
        tile.setImage(result);
      } else {
        tile.setState(TileState.ERROR);
      }
    };

    image.onerror = () => {
      rememberMissing(keyOf(ancestor.z, ancestor.x, ancestor.y));
      if (tile.getState() === TileState.LOADING) {
        attempt(tile, z, x, y, levels + 1);
      }
    };

    image.src = tileUrl(template, ancestor.z, ancestor.x, ancestor.y);
  };

  return (tile) => {
    const imageTile = tile as ImageTile;
    const [z, unwrappedX, y] = imageTile.getTileCoord();
    const x = wrapX(z, unwrappedX);
    attempt(imageTile, z, x, y, firstLevelToRequest(z, x, y, missing, maxLevels));
  };
}

/** Crops from the ancestor the quadrant of the requested tile and brings it to full size. */
function enlargeQuadrant(image: HTMLImageElement, ancestor: Ancestor): HTMLCanvasElement | null {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    return null;
  }
  const cropWidth = width / ancestor.scale;
  const cropHeight = height / ancestor.scale;
  context.drawImage(
    image,
    ancestor.column * cropWidth,
    ancestor.row * cropHeight,
    cropWidth,
    cropHeight,
    0,
    0,
    width,
    height,
  );
  return canvas;
}

function keyOf(z: number, x: number, y: number): string {
  return `${z}/${x}/${y}`;
}
