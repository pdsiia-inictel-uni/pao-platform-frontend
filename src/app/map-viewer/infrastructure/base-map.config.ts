/** Base map of the viewer: satellite imagery. */
export const SATELLITE_BASE_MAP = {
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false',
  attribution: '© Esri, Maxar, Earthstar Geographics',
  maxZoom: 19,
  /** Levels descended looking for imagery before leaving the tile empty (z19 → z14). */
  fallbackLevels: 5,
} as const;
