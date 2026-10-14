/**
 * Base map of the viewer: satellite imagery.
 *
 * <p><strong>A single background, on purpose.</strong> An aguajal orthophoto is
 * compared against the aerial image of the same ground, and any label, road or
 * cartography drawn on top gets in the way of that comparison. So the viewer
 * offers no background selector.
 *
 * <p><strong>Selection criterion.</strong> A free source WITHOUT an API key: a
 * key in the bundle is a public key, which expires and has to be rotated.
 *
 * <p><strong>Attribution.</strong> Esri asks for it in its terms of use;
 * OpenLayers paints it in the attribution control, always present on the map.
 *
 * <p><strong>The domain here and the CSP go together.</strong> `img-src` lists
 * this tile server in `angular.json` (dev server) and in
 * `deploy/security-headers.inc` (Nginx). Changing the provider requires touching
 * those two lines too: a background whose CSP is not updated stays blank loudly
 * instead of opening the origin with a wildcard.
 *
 * <p>It is the only internet dependency at run time: without connection the
 * viewer keeps working, and only the background is lost.
 *
 * <p><strong>Uneven detail.</strong> Esri does not reach z19 everywhere: over the
 * flights of Loreto it stops at z17. `blankTile=false` makes it answer 404 —instead
 * of a tile saying «Map data not yet available»— where it has no imagery, and
 * `fallback-tiles.ts` then enlarges the lower level.
 */
export const SATELLITE_BASE_MAP = {
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false',
  attribution: '© Esri, Maxar, Earthstar Geographics',
  maxZoom: 19,
  /** Levels descended looking for imagery before leaving the tile empty (z19 → z14). */
  fallbackLevels: 5,
} as const;
