import { Injectable, OnDestroy } from '@angular/core';
import { Subject } from 'rxjs';

import Map from 'ol/Map';
import View from 'ol/View';
import { ScaleLine, defaults as defaultControls } from 'ol/control';
import Point from 'ol/geom/Point';
import { fromLonLat, toLonLat } from 'ol/proj';
import type { Coordinate } from 'ol/coordinate';
import type MapBrowserEvent from 'ol/MapBrowserEvent';
import type Feature from 'ol/Feature';
import type { Extent as OlExtent } from 'ol/extent';

import { environment } from '../../../environments/environment';
import { Extent } from '../../shared/domain/model/extent';
import { SpeciesCount, summarizeSpecies } from '../../projects/domain/model/palm-inventory';
import {
  ProjectVectorLayer,
  SELECTED,
  createVectorLayer,
  setHiddenSpecies,
} from '../../projects/infrastructure/vector-layer.factory';
import { ImageProperties } from '../../reports/domain/model/flight.entity';
import { ResultsLayer, createResultsLayer } from '../../reports/infrastructure/results-layer.factory';
import { SATELLITE_BASE_MAP } from './base-map.config';
import { VIEW_CRS, createBaseLayer, extentToView } from './map.factory';

function motion(ms: number): number {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : ms;
}

type MapEvent = MapBrowserEvent<PointerEvent | KeyboardEvent | WheelEvent>;

/** A feature of a vector layer under the cursor, and the layer it belongs to. */
export interface VectorHit {
  readonly slug: string;
  readonly feature: Feature;
}

/** A photo of the flight under the cursor. */
export interface ResultHit extends GeographicPoint {
  readonly properties: ImageProperties;
  readonly coordinate: Coordinate;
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
  private resultsLayer: ResultsLayer | null = null;

  /** Vector layers (KML) on the map, by slug. Several at once: they are outlines. */
  private readonly vectorLayers = new globalThis.Map<string, ProjectVectorLayer>();
  private selectedVector: Feature | null = null;
  private readonly vectorFailedSubject = new Subject<string>();
  private readonly vectorLoadedSubject = new Subject<VectorLoaded>();

  private readonly clicksSubject = new Subject<GeographicPoint>();
  private readonly movesSubject = new Subject<GeographicPoint>();
  private readonly resultsLoadedSubject = new Subject<number | null>();

  readonly clicks$ = this.clicksSubject.asObservable();
  /** Cursor over the map (without dragging), in degrees. */
  readonly moves$ = this.movesSubject.asObservable();
  /** Count of the loaded points, or `null` if the download failed. */
  readonly resultsLoaded$ = this.resultsLoadedSubject.asObservable();

  /** Slug of a vector layer whose GeoJSON could not be downloaded; it was already removed. */
  readonly vectorFailed$ = this.vectorFailedSubject.asObservable();

  readonly vectorLoaded$ = this.vectorLoadedSubject.asObservable();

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

    this.vectorLayers.forEach((layer) => this.map?.addLayer(layer));
  }

  ngOnDestroy(): void {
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

  fitArea(extent: Extent): void {
    this.fit(extentToView(extent), 16);
  }

  /** Mounts the results of the flight and frames the map over them. */
  mountResults(url: string): void {
    this.unmountResults();

    this.resultsLayer = createResultsLayer(url);
    this.map?.addLayer(this.resultsLayer);

    const source = this.resultsLayer.getSource();
    source?.once('featuresloadend', () => {
      this.fit(source.getExtent(), 17);
      this.resultsLoadedSubject.next(source.getFeatures().length);
    });

    source?.once('featuresloaderror', () => this.resultsLoadedSubject.next(null));
  }

  unmountResults(): void {
    if (this.resultsLayer) {
      this.map?.removeLayer(this.resultsLayer);
      this.resultsLayer = null;
    }
  }

  resultAt(point: GeographicPoint): ResultHit | null {
    const pixel = this.pixelOf(point);
    const layer = this.resultsLayer;
    if (!this.map || !layer || !pixel) {
      return null;
    }
    const feature = this.map.forEachFeatureAtPixel(
      pixel,
      (found) => found as Feature,
      { layerFilter: (l) => l === layer, hitTolerance: 6 },
    );
    const geometry = feature?.getGeometry();
    if (!feature || !(geometry instanceof Point)) {
      return null;
    }
    const coordinate = geometry.getCoordinates();
    const [lon, lat] = toLonLat(coordinate, VIEW_CRS);
    return { properties: feature.getProperties() as ImageProperties, coordinate, lon, lat };
  }

  /** The photo with this image index, if the results are on the map. */
  resultByIndex(index: number): ImageProperties | null {
    const feature = this.resultsLayer?.getSource()?.getFeatures().find((f) => f.get('image_index') === index);
    return feature ? feature.getProperties() as ImageProperties : null;
  }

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

  /** Shows a vector layer of the project and frames the map over it. */
  mountVector(slug: string, url: string): void {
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
      this.fit(source.getExtent(), 18);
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

  vectorAt(point: GeographicPoint): VectorHit | null {
    const pixel = this.pixelOf(point);
    if (!this.map || !pixel || this.vectorLayers.size === 0) {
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

  toViewCoordinate(point: GeographicPoint): Coordinate {
    return fromLonLat([point.lon, point.lat], VIEW_CRS);
  }

  updateSize(): void {
    this.map?.updateSize();
  }

  private pixelOf(point: GeographicPoint): number[] | null {
    return this.map?.getPixelFromCoordinate(this.toViewCoordinate(point)) ?? null;
  }

  /** An empty layer has an infinite extent: there is nothing to frame. */
  private fit(extent: OlExtent | null, maxZoom: number): void {
    if (extent && Number.isFinite(extent[0])) {
      this.map?.getView().fit(extent, { padding: [80, 80, 80, 80], duration: motion(450), maxZoom });
    }
  }

  private emit(target: Subject<GeographicPoint>, event: MapEvent): void {
    const [lon, lat] = toLonLat(event.coordinate, VIEW_CRS);
    target.next({ lon, lat });
  }
}
