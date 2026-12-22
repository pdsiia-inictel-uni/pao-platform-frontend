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
import { SpeciesCount, summarizeSpecies } from '../../projects/domain/model/palm-inventory';
import {
  ProjectVectorLayer,
  SELECTED,
  createVectorLayer,
  setHiddenSpecies,
} from '../../projects/infrastructure/vector-layer.factory';
import { ResultsLayer, createResultsLayer } from '../../reports/infrastructure/results-layer.factory';
import { SATELLITE_BASE_MAP } from './base-map.config';
import { VIEW_CRS, createBaseLayer, createRasterLayer, extentToView } from './map.factory';

/** With an orthophoto the raster is enlarged beyond its native resolution to inspect single pixels. */
const DEEP_MAX_ZOOM = 24;

/** How a floating panel is brought fully on screen: a short pan, with a margin. */
const PAN_INTO_VIEW = { margin: 12, animation: { duration: 250 } } as const;

function motion(ms: number): number {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : ms;
}

/** Interaction event of the map. */
type MapEvent = MapBrowserEvent<PointerEvent | KeyboardEvent | WheelEvent>;

/** Count of the results layer, once downloaded. */
export interface ResultsCount {
  readonly total: number;
  /** The ones that matter: the flight covered them and the processing did not measure them. */
  readonly failed: number;
}

/** A feature of a vector layer under the cursor, and the layer it belongs to. */
export interface VectorHit {
  readonly slug: string;
  readonly feature: Feature;
}

/** A vector layer whose GeoJSON arrived, and its palms per species if it is an inventory. */
export interface VectorLoaded {
  readonly slug: string;
  /** `null` when the layer is not a Telepalma palm inventory. */
  readonly species: SpeciesCount[] | null;
}

/** Point of the map in degrees, already converted from the CRS of the view. */
export interface GeographicPoint {
  readonly lon: number;
  readonly lat: number;
}

/** Owner of the `ol/Map`. */
@Injectable()
export class MapService implements OnDestroy {

  private map: Map | null = null;
  /** Watches the size of each floating panel, to bring it on screen once drawn. */
  private readonly overlaySizes = new globalThis.Map<Overlay, ResizeObserver>();
  private rasterLayer: TileLayer<TileWMS> | null = null;

  private resultsLayer: ResultsLayer | null = null;

  /** Vector layers (KML) on the map, by slug. Several at once: they are outlines. */
  private readonly vectorLayers = new globalThis.Map<string, ProjectVectorLayer>();
  private selectedVector: Feature | null = null;
  private readonly vectorFailedSubject = new Subject<string>();
  private readonly vectorLoadedSubject = new Subject<VectorLoaded>();

  private readonly clicksSubject = new Subject<GeographicPoint>();
  private readonly movesSubject = new Subject<GeographicPoint>();
  private readonly resultsLoadedSubject = new Subject<ResultsCount | null>();

  /** Single click on the map, in degrees. */
  readonly clicks$ = this.clicksSubject.asObservable();
  /** Cursor over the map (without dragging), in degrees. */
  readonly moves$ = this.movesSubject.asObservable();
  /** Count of the loaded points, or `null` if the download failed. */
  readonly resultsLoaded$ = this.resultsLoadedSubject.asObservable();

  /** Slug of a vector layer whose GeoJSON could not be downloaded; it was already removed. */
  readonly vectorFailed$ = this.vectorFailedSubject.asObservable();

  /** A vector layer whose features arrived. */
  readonly vectorLoaded$ = this.vectorLoadedSubject.asObservable();

  // ── Life cycle ────────────────────────────────────────────────────────────

  create(container: HTMLElement): void {
    this.map = new Map({
      target: container,
      layers: [createBaseLayer()],
      view: new View({
        center: fromLonLat(environment.initialView.centerLonLat, VIEW_CRS),
        zoom: environment.initialView.zoom,
        maxZoom: SATELLITE_BASE_MAP.maxZoom,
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
    this.vectorLayers.forEach((layer) => this.map?.addLayer(layer));
  }

  ngOnDestroy(): void {
    this.overlaySizes.forEach((sized) => sized.disconnect());
    this.overlaySizes.clear();
    this.map?.setTarget(undefined);
    this.map = null;
    this.resultsLayer = null;
    this.vectorLayers.clear();
    this.selectedVector = null;
    this.vectorFailedSubject.complete();
    this.vectorLoadedSubject.complete();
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
    this.allowDeepZoom(true);
  }

  /** Opacity of the visible raster, 0–1. Kept on the layer: nothing is downloaded again. */
  setRasterOpacity(opacity: number): void {
    this.rasterLayer?.setOpacity(Math.min(1, Math.max(0, opacity)));
  }

  unmountRaster(): void {
    if (this.rasterLayer) {
      this.map?.removeLayer(this.rasterLayer);
      this.rasterLayer = null;
    }
    this.allowDeepZoom(false);
  }

  /** How close the map can get. */
  private allowDeepZoom(deep: boolean): void {
    const view = this.map?.getView();
    if (!view) {
      return;
    }
    const max = deep ? DEEP_MAX_ZOOM : SATELLITE_BASE_MAP.maxZoom;
    view.setMaxZoom(max);
    const zoom = view.getZoom();
    if (zoom !== undefined && zoom > max) {
      view.animate({ zoom: max, duration: motion(250) });
    }
  }

  /** Frames the orthophoto: otherwise it would have to be searched by hand over Peru. */
  fit(layer: LayerSummary): void {
    this.map?.getView().fit(extentToView(layer.extent), {
      padding: [70, 70, 70, 70],
      duration: motion(450),
      maxZoom: 19,
    });
  }

  /** Frames any area: the one of all the layers of the project. */
  fitArea(extent: Extent): void {
    this.map?.getView().fit(extentToView(extent), {
      padding: [70, 70, 70, 70],
      duration: motion(450),
      maxZoom: 16,
    });
  }

  // ── Layer of results per image ────────────────────────────────────────────

  /** Mounts the results of the flight and frames the map over them. */
  mountResults(url: string): void {
    this.unmountResults();

    this.resultsLayer = createResultsLayer(url);
    this.map?.addLayer(this.resultsLayer);

    const source = this.resultsLayer.getSource();
    source?.once('featuresloadend', () => {
      const extent = source.getExtent();
      if (extent && Number.isFinite(extent[0])) {
        this.map?.getView().fit(extent, {
          padding: [80, 80, 80, 80],
          duration: motion(450),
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

  /** Results point under a screen pixel, if any. */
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

  /** Results point by its image index. */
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
      duration: motion(550),
    });
  }

  // ── Vector layers (KML) ───────────────────────────────────────────────────

  /** Shows a vector layer of the project. */
  mountVector(slug: string, url: string, fit: boolean): void {
    if (this.vectorLayers.has(slug)) {
      return;
    }
    const layer = createVectorLayer(url, slug);
    this.vectorLayers.set(slug, layer);
    this.map?.addLayer(layer);

    const source = layer.getSource();
    source?.once('featuresloadend', () => {
      const attributes = source.getFeatures().map((f) => f.get('attributes'));
      this.vectorLoadedSubject.next({
        slug,
        species: summarizeSpecies(attributes),
      });
      const extent = source.getExtent();
      if (fit && extent && Number.isFinite(extent[0])) {
        this.map?.getView().fit(extent, { padding: [80, 80, 80, 80], duration: motion(450), maxZoom: 18 });
      }
    });
    source?.once('featuresloaderror', () => {
      this.unmountVector(slug);
      this.vectorFailedSubject.next(slug);
    });
  }

  unmountVector(slug: string): void {
    const layer = this.vectorLayers.get(slug);
    if (!layer) {
      return;
    }
    if (this.selectedVector && layer.getSource()?.hasFeature(this.selectedVector)) {
      this.selectVector(null);
    }
    this.map?.removeLayer(layer);
    this.vectorLayers.delete(slug);
  }

  unmountVectors(): void {
    [...this.vectorLayers.keys()].forEach((slug) => this.unmountVector(slug));
  }

  /** Vector feature under a screen pixel, if any. */
  vectorAt(pixel: [number, number]): VectorHit | null {
    if (!this.map || this.vectorLayers.size === 0) {
      return null;
    }
    const layers = new Set<unknown>(this.vectorLayers.values());
    let hit: VectorHit | null = null;
    this.map.forEachFeatureAtPixel(
      pixel,
      (feature, layer) => {
        hit = { slug: layer.get('slug') as string, feature: feature as Feature };
        return true;
      },
      { layerFilter: (l) => layers.has(l), hitTolerance: 5 },
    );
    return hit;
  }

  /** Hides the palms of these species in a vector layer; the rest stay. */
  setHiddenSpecies(slug: string, hidden: ReadonlySet<string>): void {
    const layer = this.vectorLayers.get(slug);
    if (layer) {
      setHiddenSpecies(layer, hidden);
    }
  }

  /** Highlights a feature (or none): it is the one the open panel talks about. */
  selectVector(feature: Feature | null): void {
    this.selectedVector?.set(SELECTED, false);
    this.selectedVector = feature;
    feature?.set(SELECTED, true);
  }

  // ── Overlays ──────────────────────────────────────────────────────────────

  /** Anchors an element of the DOM to a coordinate. */
  createOverlay(element: HTMLElement, positioning: Positioning): Overlay | null {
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
    const sized = new ResizeObserver(() => {
      if (overlay.getPosition() && element.offsetWidth > 0) {
        overlay.panIntoView(PAN_INTO_VIEW);
      }
    });
    sized.observe(element);
    this.overlaySizes.set(overlay, sized);
    return overlay;
  }

  /** Places a panel next to its point and brings it whole on screen. */
  placeOverlay(overlay: Overlay, coordinate: Coordinate, positioning: Positioning): void {
    overlay.setPositioning(positioning);
    overlay.setPosition(coordinate);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (overlay.getPosition() && overlay.getElement()?.offsetWidth) {
        overlay.panIntoView(PAN_INTO_VIEW);
      }
    }));
  }

  removeOverlay(overlay: Overlay): void {
    this.overlaySizes.get(overlay)?.disconnect();
    this.overlaySizes.delete(overlay);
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
