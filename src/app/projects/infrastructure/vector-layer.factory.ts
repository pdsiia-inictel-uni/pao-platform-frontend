import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import GeoJSON from 'ol/format/GeoJSON';
import Circle from 'ol/style/Circle';
import Fill from 'ol/style/Fill';
import Stroke from 'ol/style/Stroke';
import Style from 'ol/style/Style';
import type Feature from 'ol/Feature';
import type { FeatureLike } from 'ol/Feature';

import { GEOGRAPHIC_CRS, VIEW_CRS } from '../../map-viewer/infrastructure/map.factory';
import { speciesOf } from '../domain/model/palm-inventory';

/** Vector layers of the project (KML): points, lines and polygons. */

/** Colours that stand out over vegetation and bare soil. */
export const VECTOR_PALETTE = ['#a855f7', '#22d3ee', '#ec4899', '#84cc16', '#f8fafc', '#fb923c'] as const;

/** Mark of the selected feature, set and cleared by the map service. */
export const SELECTED = '__selected';

/** Property of the layer: keys of the species the user turned off in the legend. */
export const HIDDEN_SPECIES = 'hiddenSpecies';

export function vectorColor(slug: string): string {
  let hash = 0;
  for (let i = 0; i < slug.length; i++) {
    hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
  }
  return VECTOR_PALETTE[hash % VECTOR_PALETTE.length];
}

function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function stylesFor(color: string, selected: boolean): Style[] {
  const width = selected ? 4 : 2.25;
  const halo = new Style({
    stroke: new Stroke({ color: 'rgba(15, 23, 42, 0.55)', width: width + 2.5 }),
  });
  const main = new Style({
    stroke: new Stroke({ color, width }),
    fill: new Fill({ color: withAlpha(color, selected ? 0.28 : 0.08) }),
    image: new Circle({
      radius: selected ? 7.5 : 5.5,
      fill: new Fill({ color }),
      stroke: new Stroke({ color: 'rgba(15, 23, 42, 0.8)', width: selected ? 2.5 : 1.5 }),
    }),
  });
  return [halo, main];
}

export type ProjectVectorLayer = VectorLayer<VectorSource<Feature>>;

// ── Palms of a Telepalma inventory ─────────────────────────────────────────

/** Radius of a palm on screen, in pixels: far away and close up. */
const PALM_RADIUS_FAR = 4.5;
const PALM_RADIUS_NEAR = 6;
/** Metres per pixel under which the map counts as «close up» (about zoom 17). */
const NEAR_RESOLUTION = 1;

/** Radius on screen of a palm: a point, never its crown. */
export function palmRadiusPx(resolution: number): number {
  return resolution < NEAR_RESOLUTION ? PALM_RADIUS_NEAR : PALM_RADIUS_FAR;
}

/** Style of a palm: a solid dot of its species with a white ring, which stands out over any vegetation. */
function palmStyles(color: string, radius: number, selected: boolean): Style[] {
  const styles: Style[] = [];
  if (selected) {
    styles.push(new Style({
      image: new Circle({
        radius: radius + 5,
        fill: new Fill({ color: 'rgba(255, 255, 255, 0.35)' }),
        stroke: new Stroke({ color: '#ffffff', width: 2 }),
      }),
      zIndex: 2,
    }));
  }
  styles.push(new Style({
    image: new Circle({
      radius: selected ? radius + 1.5 : radius,
      fill: new Fill({ color }),
      stroke: new Stroke({ color: '#ffffff', width: selected ? 2.5 : 1.5 }),
    }),
    zIndex: selected ? 3 : 1,
  }));
  return styles;
}

/** Style function of a palm, or `null` if the feature is not one. */
function palmStyle(layer: ProjectVectorLayer) {
  const cache = new Map<string, Style[]>();
  return (feature: FeatureLike, resolution: number): Style[] | undefined | null => {
    const attributes = feature.get('attributes') as Record<string, string> | undefined;
    const species = speciesOf(attributes);
    if (!species) {
      return null;
    }
    const hidden = layer.get(HIDDEN_SPECIES) as ReadonlySet<string> | undefined;
    if (hidden?.has(species.key)) {
      // Not drawn, and so not clickable either: OpenLayers hit-tests what it paints.
      return undefined;
    }
    const radius = palmRadiusPx(resolution);
    const selected = !!feature.get(SELECTED);
    const key = `${species.color}|${radius}|${selected}`;
    let styles = cache.get(key);
    if (!styles) {
      styles = palmStyles(species.color, radius, selected);
      cache.set(key, styles);
    }
    return styles;
  };
}

/** Builds the layer from the URL of its GeoJSON. */
export function createVectorLayer(url: string, slug: string): ProjectVectorLayer {
  const color = vectorColor(slug);
  // Two styles for the whole layer, built once: not one per feature and frame.
  const normal = stylesFor(color, false);
  const selected = stylesFor(color, true);

  const layer: ProjectVectorLayer = new VectorLayer({
    source: new VectorSource<Feature>({
      url,
      format: new GeoJSON({ dataProjection: GEOGRAPHIC_CRS, featureProjection: VIEW_CRS }),
    }),
    zIndex: 5,
    // Thousands of points: decluttering and re-sorting while panning cost more than they give.
    updateWhileInteracting: false,
  });
  const palm = palmStyle(layer);
  layer.setStyle((feature: FeatureLike, resolution: number) => {
    const styles = palm(feature, resolution);
    if (styles !== null) {
      return styles;
    }
    return feature.get(SELECTED) ? selected : normal;
  });
  layer.set('slug', slug);
  return layer;
}

/** Turns species of the legend on or off. Only the style changes: nothing is downloaded. */
export function setHiddenSpecies(layer: ProjectVectorLayer, hidden: ReadonlySet<string>): void {
  layer.set(HIDDEN_SPECIES, hidden);
  layer.changed();
}

