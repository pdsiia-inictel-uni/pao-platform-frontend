import type ImageTile from 'ol/ImageTile';
import type Tile from 'ol/Tile';
import TileState from 'ol/TileState';

/**
 * Loading of the base map tiles with fallback to lower levels.
 *
 * <p><strong>The problem.</strong> Esri World Imagery does not have the same detail
 * everywhere. Over the aguajales of Loreto its imagery reaches z17; from z18 the
 * server answers 200 with a tile saying «Map data not yet available». A small
 * drone orthophoto is framed at z19, so the viewer showed it surrounded by that
 * notice repeated on every tile.
 *
 * <p><strong>The solution.</strong> With `blankTile=false` in the URL
 * (`base-map.config.ts`) Esri answers 404 instead of the notice. On that 404 the
 * ancestor tile —the one of the lower level that contains it— is requested, the
 * quadrant that belongs to it is cropped and enlarged to tile size: the same
 * ground, less sharp, never a sign.
 *
 * <p>It is not solved with a fixed `maxZoom`: the available level changes from one
 * place to another, and any cap either wastes detail where it exists or leaves the
 * notice where it does not.
 *
 * <p><strong>Without touching the CSP.</strong> The images still come from the same
 * server (`img-src`) and the crop is done in an in-memory canvas, without `data:`
 * or `blob:`. Esri serves its tiles with `Access-Control-Allow-Origin: *`, so the
 * canvas is not tainted.
 */

/**
 * Cap of remembered missing tiles. When full it is emptied: it is a cache of saved
 * requests, not data that must be kept.
 */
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

/**
 * First fallback level worth requesting.
 *
 * <p>If a tile gave 404, every tile that fits inside it is missing too: Esri's
 * detail is extended by areas, not tile by tile. Skipping those requests turns
 * three trips to the server (z19, z18, z17) into one.
 */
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

/**
 * `tileLoadFunction` for an XYZ source whose server answers 404 where there is
 * no imagery.
 *
 * <p>Every call creates its own record of missing tiles: it lives as long as the
 * layer, which is as long as the viewer.
 *
 * <p>An `<img>` does not tell a 404 from a network cut, so a transient failure is
 * also recorded as missing. The effect is limited: that area is seen with the
 * lower level until the viewer is opened again.
 *
 * @param template URL with `{z}`, `{x}` and `{y}`.
 * @param maxLevels How many levels are descended before leaving the tile empty.
 */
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
