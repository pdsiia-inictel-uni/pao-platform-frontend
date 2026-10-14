import { Injectable, OnDestroy } from '@angular/core';
import { Subject } from 'rxjs';

import Map from 'ol/Map';
import Overlay from 'ol/Overlay';
import View from 'ol/View';
import TileLayer from 'ol/layer/Tile';
import TileWMS from 'ol/source/TileWMS';
import { ScaleLine, defaults as defaultControls } from 'ol/control';
import { fromLonLat, toLonLat } from 'ol/proj';
import type { Coordinate } from 'ol/coordinate';
import type MapBrowserEvent from 'ol/MapBrowserEvent';
import type { Positioning } from 'ol/Overlay';

import type Feature from 'ol/Feature';

import { environment } from '../../../environments/environment';
import { Extent, LayerSummary } from '../../catalog/domain/model/raster-layer.entity';
import { ResultsLayer, createResultsLayer } from '../../reports/infrastructure/results-layer.factory';
import { VIEW_CRS, createBaseLayer, createRasterLayer, extentToView } from './map.factory';

/**
 * Interaction event of the map. OpenLayers 10 types `Map.on` with the union of
 * the DOM events that can originate it, so the handlers must accept that union.
 */
type MapEvent = MapBrowserEvent<PointerEvent | KeyboardEvent | WheelEvent>;

/** Count of the results layer, once downloaded. */
export interface ResultsCount {
  readonly total: number;
  /** The ones that matter: the flight covered them and the processing did not measure them. */
  readonly failed: number;
}

/** Point of the map in degrees, already converted from the CRS of the view. */
export interface GeographicPoint {
  readonly lon: number;
  readonly lat: number;
}

/**
 * Owner of the `ol/Map`.
 *
 * <p><strong>Why a service and not the component.</strong> How a map is drawn and
 * what is shown on screen change for different reasons. EVERYTHING that knows
 * about OpenLayers stays here; the component only presents and reacts to signals.
 *
 * <p><strong>Scope.</strong> Provided in the viewer component, not in the root:
 * there is one map per viewer instance and its life cycle is the one of that
 * instance. A root service would survive navigation and leave an `ol/Map`
 * pointing to an element of the DOM already destroyed.
 *
 * <p><strong>Order of the layers.</strong> The satellite background is the first
 * layer of the map; the orthophoto, the flight results and the measurements are
 * added afterwards and always stay on top.
 */
@Injectable()
export class MapService implements OnDestroy {

  private map: Map | null = null;
  private rasterLayer: TileLayer<TileWMS> | null = null;

  private resultsLayer: ResultsLayer | null = null;

  private readonly clicksSubject = new Subject<GeographicPoint>();
  private readonly movesSubject = new Subject<GeographicPoint>();
  private readonly resultsLoadedSubject = new Subject<ResultsCount | null>();

  /** Single click on the map, in degrees. */
  readonly clicks$ = this.clicksSubject.asObservable();
  /** Cursor over the map (without dragging), in degrees. */
  readonly moves$ = this.movesSubject.asObservable();
  /**
   * Count of the loaded points, or `null` if the download failed.
   *
   * <p>The vector source downloads the GeoJSON by itself and asynchronously, so
   * whoever mounts the layer cannot know from the return value whether it
   * worked. This is what tells them.
   *
   * <p>The count is made here, over the already parsed features, and not with a
   * second request to the server: the data is already in memory, and asking for
   * it separately would allow the figure of the panel and what is painted to differ.
   */
  readonly resultsLoaded$ = this.resultsLoadedSubject.asObservable();

  // ── Life cycle ────────────────────────────────────────────────────────────

  create(container: HTMLElement): void {
    this.map = new Map({
      target: container,
      layers: [createBaseLayer()],
      view: new View({
        center: fromLonLat(environment.initialView.centerLonLat, VIEW_CRS),
        zoom: environment.initialView.zoom,
        // The raster is enlarged beyond its native resolution to inspect single
        // pixels; without raising maxZoom, the viewer would stop earlier.
        maxZoom: 24,
        constrainResolution: false,
      }),
      controls: defaultControls({ attributionOptions: { collapsible: true } })
        .extend([new ScaleLine({ units: 'metric' })]),
    });

    this.map.on('singleclick', (event) => this.emit(this.clicksSubject, event as MapEvent));
    this.map.on('pointermove', (event) => {
      const e = event as MapEvent;
      if (!e.dragging) {
        this.emit(this.movesSubject, e);
      }
    });

    // If a layer was selected before the map existed.
    if (this.rasterLayer) {
      this.map.addLayer(this.rasterLayer);
    }
  }

  ngOnDestroy(): void {
    this.map?.setTarget(undefined);
    this.map = null;
    this.resultsLayer = null;
    this.clicksSubject.complete();
    this.movesSubject.complete();
    this.resultsLoadedSubject.complete();
  }

  /** Raw instance. Only for collaborators that already encapsulate their own OL. */
  get instance(): Map | null {
    return this.map;
  }

  // ── Raster layer ──────────────────────────────────────────────────────────

  mountRaster(layer: LayerSummary): void {
    this.unmountRaster();

    this.rasterLayer = createRasterLayer(layer);
    this.map?.addLayer(this.rasterLayer);
  }

  unmountRaster(): void {
    if (this.rasterLayer) {
      this.map?.removeLayer(this.rasterLayer);
      this.rasterLayer = null;
    }
  }

  /** Frames the orthophoto: otherwise it would have to be searched by hand over Peru. */
  fit(layer: LayerSummary): void {
    this.map?.getView().fit(extentToView(layer.extent), {
      padding: [70, 70, 70, 70],
      duration: 450,
      maxZoom: 19,
    });
  }

  /**
   * Frames any area: the one of all the layers of the project.
   *
   * <p>`maxZoom` lower than for a single layer: here the whole is being looked at,
   * and zooming into the detail of one image would hide the rest.
   */
  fitArea(extent: Extent): void {
    this.map?.getView().fit(extentToView(extent), {
      padding: [70, 70, 70, 70],
      duration: 450,
      maxZoom: 16,
    });
  }

  // ── Layer of results per image ────────────────────────────────────────────

  /**
   * Mounts the results of the flight and frames the map over them.
   *
   * <p>It coexists with the orthophoto instead of replacing it: the point of this
   * layer is seeing the processing gaps OVER the ground that was flown, and that
   * needs both at once.
   */
  mountResults(url: string): void {
    this.unmountResults();

    this.resultsLayer = createResultsLayer(url);
    this.map?.addLayer(this.resultsLayer);

    // The framing can NOT be done here: the source downloads the GeoJSON
    // asynchronously and its extent is empty until it finishes. The event is
    // awaited instead of polling with a timer.
    const source = this.resultsLayer.getSource();
    source?.once('featuresloadend', () => {
      const extent = source.getExtent();
      if (extent && Number.isFinite(extent[0])) {
        this.map?.getView().fit(extent, {
          padding: [80, 80, 80, 80],
          duration: 450,
          maxZoom: 17,
        });
      }
      const features = source.getFeatures();
      this.resultsLoadedSubject.next({
        total: features.length,
        failed: features.filter((f) => f.get('status') === 'FAILED').length,
      });
    });

    source?.once('featuresloaderror', () => this.resultsLoadedSubject.next(null));
  }

  unmountResults(): void {
    if (this.resultsLayer) {
      this.map?.removeLayer(this.resultsLayer);
      this.resultsLayer = null;
    }
  }

  get hasResults(): boolean {
    return this.resultsLayer !== null;
  }

  /**
   * Results point under a screen pixel, if any.
   *
   * <p>`hitTolerance` in pixels: hitting a 5 px circle on a moving map is awkward
   * without a margin. `layerFilter` limits the search to this layer so a click
   * does not return geometry of the measurement.
   */
  resultAt(pixel: [number, number]): Feature | null {
    if (!this.map || !this.resultsLayer) {
      return null;
    }
    const layer = this.resultsLayer;
    const found = this.map.forEachFeatureAtPixel(
      pixel,
      (feature) => feature as Feature,
      { layerFilter: (l) => l === layer, hitTolerance: 6 },
    );
    return found ?? null;
  }

  /**
   * Results point by its image index.
   *
   * <p>The chat → map link needs it: the answer says «image 162» and THAT mark has
   * to be located, not the one under a pixel. It is searched by the index of the
   * PDF, which is the stable identity —the order of the features is not.
   */
  resultByIndex(index: number): Feature | null {
    const source = this.resultsLayer?.getSource();
    if (!source) {
      return null;
    }
    return source.getFeatures().find((f) => f.get('image_index') === index) ?? null;
  }

  /** Screen pixel of a geographic point, to query `resultAt`. */
  pixelOf(point: GeographicPoint): [number, number] | null {
    return this.toPixel(this.toViewCoordinate(point));
  }

  /** Centres and zooms on a coordinate. It is the «fly there» of the requirement. */
  flyTo(point: GeographicPoint, minZoom = 17): void {
    const view = this.map?.getView();
    if (!view) {
      return;
    }
    view.animate({
      center: this.toViewCoordinate(point),
      zoom: Math.max(view.getZoom() ?? minZoom, minZoom),
      duration: 550,
    });
  }

  // ── Overlays ──────────────────────────────────────────────────────────────

  /**
   * Anchors an element of the DOM to a coordinate.
   *
   * <p>`stopEvent: true` is essential: without it, a click inside the floating
   * panel would also reach the map and trigger another pixel query right behind
   * the panel itself.
   */
  createOverlay(element: HTMLElement, positioning: Positioning): Overlay | null {
    // Returns null and not a loose overlay if the map does not exist yet: an
    // overlay without a map is never shown, and whoever kept it believing it valid
    // would not try to create it again. Better that the caller sees it failed.
    if (!this.map) {
      return null;
    }
    const overlay = new Overlay({
      element,
      positioning,
      stopEvent: true,
      insertFirst: false,
    });
    this.map.addOverlay(overlay);
    return overlay;
  }

  removeOverlay(overlay: Overlay): void {
    this.map?.removeOverlay(overlay);
  }

  /** Coordinate in the CRS of the view from degrees. */
  toViewCoordinate(point: GeographicPoint): Coordinate {
    return fromLonLat([point.lon, point.lat], VIEW_CRS);
  }

  /** Screen pixel of a coordinate; null if the map does not exist yet. */
  toPixel(coordinate: Coordinate): [number, number] | null {
    const pixel = this.map?.getPixelFromCoordinate(coordinate);
    return pixel ? [pixel[0], pixel[1]] : null;
  }

  /** Size of the canvas in pixels, to decide where to open a panel. */
  size(): [number, number] | null {
    const s = this.map?.getSize();
    return s ? [s[0], s[1]] : null;
  }

  /** Recomputes the canvas after a size change of the container. */
  updateSize(): void {
    this.map?.updateSize();
  }

  private emit(target: Subject<GeographicPoint>, event: MapEvent): void {
    const [lon, lat] = toLonLat(event.coordinate, VIEW_CRS);
    target.next({ lon, lat });
  }
}
