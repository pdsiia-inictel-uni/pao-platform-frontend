import Map from 'ol/Map';
import Overlay from 'ol/Overlay';
import Feature from 'ol/Feature';
import { LineString, Polygon } from 'ol/geom';
import Draw from 'ol/interaction/Draw';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import { getArea, getLength } from 'ol/sphere';
import { Circle as CircleStyle, Fill, Stroke, Style } from 'ol/style';
import type { EventsKey } from 'ol/events';
import { unByKey } from 'ol/Observable';

import { formatArea, formatDistance } from '../../shared/infrastructure/geo/utm';

export type MeasureMode = 'distance' | 'area' | null;

/** Measurement of distances and areas on the map. */
export class MeasurementTool {

  private readonly source = new VectorSource();
  private readonly layer: VectorLayer<VectorSource>;
  private readonly overlays: Overlay[] = [];

  private interaction: Draw | null = null;
  private changeKey: EventsKey | null = null;

  constructor(private readonly map: Map) {
    this.layer = new VectorLayer({
      source: this.source,
      // Above the raster layers, whatever happens.
      zIndex: 100,
      style: new Style({
        fill: new Fill({ color: 'rgba(0, 87, 168, 0.15)' }),
        stroke: new Stroke({ color: '#0057A8', width: 2.5 }),
        image: new CircleStyle({
          radius: 5,
          fill: new Fill({ color: '#0057A8' }),
          stroke: new Stroke({ color: '#ffffff', width: 2 }),
        }),
      }),
    });
    this.map.addLayer(this.layer);
  }

  /** Activates a measurement mode; passing `null` deactivates it. */
  activate(mode: MeasureMode): void {
    this.stopInteraction();

    if (mode === null) {
      this.map.getViewport().style.cursor = '';
      return;
    }

    this.map.getViewport().style.cursor = 'crosshair';

    this.interaction = new Draw({
      source: this.source,
      type: mode === 'area' ? 'Polygon' : 'LineString',
      style: new Style({
        fill: new Fill({ color: 'rgba(0, 87, 168, 0.12)' }),
        stroke: new Stroke({ color: '#0057A8', width: 2, lineDash: [8, 6] }),
        image: new CircleStyle({
          radius: 5,
          fill: new Fill({ color: '#ffffff' }),
          stroke: new Stroke({ color: '#0057A8', width: 2 }),
        }),
      }),
    });

    this.interaction.on('drawstart', (event) => this.onDrawStart(event.feature));
    this.interaction.on('drawend', () => this.onDrawEnd());

    this.map.addInteraction(this.interaction);
  }

  /** Removes strokes and labels, and deactivates the tool. */
  clear(): void {
    this.stopInteraction();
    this.map.getViewport().style.cursor = '';
    this.source.clear();
    for (const overlay of this.overlays) {
      this.map.removeOverlay(overlay);
    }
    this.overlays.length = 0;
  }

  /** Releases everything added to the map. Must be called when the component is destroyed. */
  destroy(): void {
    this.clear();
    this.map.removeLayer(this.layer);
  }

  // ── Internal ──────────────────────────────────────────────────────────────

  private onDrawStart(feature: Feature): void {
    const label = this.createLabel();

    this.changeKey = feature.getGeometry()!.on('change', (event) => {
      const geometry = event.target as LineString | Polygon;
      const isArea = geometry instanceof Polygon;

      label.element.textContent = isArea
        ? formatArea(getArea(geometry))
        : formatDistance(getLength(geometry));

      label.overlay.setPosition(
        isArea
          ? geometry.getInteriorPoint().getCoordinates().slice(0, 2)
          : geometry.getLastCoordinate(),
      );
    }) as EventsKey;
  }

  private onDrawEnd(): void {
    if (this.changeKey) {
      unByKey(this.changeKey);
      this.changeKey = null;
    }
    // The mode stays active: measuring several times in a row is the usual case.
  }

  /** Creates the floating label. */
  private createLabel(): { element: HTMLElement; overlay: Overlay } {
    const element = document.createElement('div');
    element.className = 'measure-label';

    const overlay = new Overlay({
      element,
      offset: [0, -14],
      positioning: 'bottom-center',
      stopEvent: false,
    });

    this.map.addOverlay(overlay);
    this.overlays.push(overlay);

    return { element, overlay };
  }

  private stopInteraction(): void {
    if (this.interaction) {
      this.map.removeInteraction(this.interaction);
      this.interaction = null;
    }
    if (this.changeKey) {
      unByKey(this.changeKey);
      this.changeKey = null;
    }
  }
}
