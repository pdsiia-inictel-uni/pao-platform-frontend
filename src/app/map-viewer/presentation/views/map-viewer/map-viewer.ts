import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Subject, catchError, debounceTime, filter, of, switchMap, take, tap } from 'rxjs';

import Overlay from 'ol/Overlay';
import { toLonLat } from 'ol/proj';
import type { Coordinate } from 'ol/coordinate';
import type { Positioning } from 'ol/Overlay';

import { PixelSample } from '../../../../analysis/domain/model/pixel-sample.entity';
import { PixelApi } from '../../../../analysis/infrastructure/pixel-api';
import {
  FloatingPixelPanel,
  ReadingState,
} from '../../../../analysis/presentation/components/floating-pixel-panel/floating-pixel-panel';
import { LayerSummary, unionExtent } from '../../../../catalog/domain/model/raster-layer.entity';
import { LayersApi } from '../../../../catalog/infrastructure/layers-api';
import { ActiveProjectStore } from '../../../../projects/application/active-project.store';
import {
  Project,
  ProjectLayer,
  ProjectSummary as ProjectSummaryEntity,
  ReportPreview as ReportPreviewEntity,
  VectorFeatureProperties,
  VectorLayer,
} from '../../../../projects/domain/model/project.entity';
import { ProjectsApi } from '../../../../projects/infrastructure/projects-api';
import { LayerSelector } from '../../../../projects/presentation/components/layer-selector/layer-selector';
import { ProjectPanel } from '../../../../projects/presentation/components/project-panel/project-panel';
import {
  ProjectUpload,
  UploadFiles,
} from '../../../../projects/presentation/components/project-upload/project-upload';
import { ReportPreview } from '../../../../projects/presentation/components/report-preview/report-preview';
import {
  SpeciesCount,
  speciesOf,
} from '../../../../projects/domain/model/palm-inventory';
import { VectorFeaturePanel } from '../../../../projects/presentation/components/vector-feature-panel/vector-feature-panel';
import { AnswerPoint } from '../../../../reports/domain/model/chat.entity';
import {
  Flight,
  ImageProperties,
  ReportDetail,
  Validation,
  chatReady,
} from '../../../../reports/domain/model/flight.entity';
import { ReportsApi } from '../../../../reports/infrastructure/reports-api';
import { ChatPanel } from '../../../../reports/presentation/components/chat-panel/chat-panel';
import { ConsistencyPanel } from '../../../../reports/presentation/components/consistency-panel/consistency-panel';
import { FlightSelector } from '../../../../reports/presentation/components/flight-selector/flight-selector';
import { ImagePanel } from '../../../../reports/presentation/components/image-panel/image-panel';
import { SessionStore } from '../../../../identity/application/session.store';
import { ToastStore } from '../../../../shared/application/toast.store';
import { toUtm } from '../../../../shared/infrastructure/geo/utm';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { VIEW_CRS } from '../../../infrastructure/map.factory';
import { GeographicPoint, MapService } from '../../../infrastructure/map.service';
import { MeasureMode, MeasurementTool } from '../../../infrastructure/measurement-tool';
import { CoordinateBar, CursorReading } from '../../components/coordinate-bar/coordinate-bar';

/** Milliseconds between readings of the cursor coordinates (~25 per second). */
const CURSOR_READING_INTERVAL = 40;

/** Wait before querying in tracking mode. */
const TRACKING_WAIT = 300;

const REJECTIONS_WITH_MESSAGE = new Set([404, 413, 415, 422]);

/** Tabs of the management panel of an open project. */
/** Below this map width a floating panel does not fit beside its point. */
const NARROW_MAP_PX = 640;

export type Tab = 'layers' | 'flights';

const TABS: readonly { readonly id: Tab; readonly icon: string }[] = [
  { id: 'layers', icon: 'layers' },
  { id: 'flights', icon: 'picture_as_pdf' },
];

const FIXED_PANEL_WIDTH = 1024;

/** Key under which the browser remembers that the user hid the panel. */
const PANEL_HIDDEN_KEY = 'geoportal.panel-hidden';

function isWideScreen(): boolean {
  return typeof window !== 'undefined' && window.innerWidth >= FIXED_PANEL_WIDTH;
}

function panelHiddenByUser(): boolean {
  try {
    return localStorage.getItem(PANEL_HIDDEN_KEY) === '1';
  } catch {
    return false; // storage blocked by the browser: the panel is simply shown
  }
}

function rememberPanelHidden(hidden: boolean): void {
  try {
    if (hidden) {
      localStorage.setItem(PANEL_HIDDEN_KEY, '1');
    } else {
      localStorage.removeItem(PANEL_HIDDEN_KEY);
    }
  } catch {
    // storage blocked: the choice lasts only this visit
  }
}

/** An image of the flight selected on the map. */
interface SelectedImage {
  readonly properties: ImageProperties;
  readonly lon: number;
  readonly lat: number;
  readonly coordinate: Coordinate;
}

/** A feature of a vector layer (KML) selected on the map. */
interface SelectedFeature {
  readonly slug: string;
  readonly layerTitle: string;
  readonly properties: VectorFeatureProperties;
  readonly coordinate: Coordinate;
}

/** A pixel reading anchored to a point of the map. */
interface Reading {
  /** Stable identity for the template `track` and the overlay map. */
  readonly id: number;
  readonly coordinate: Coordinate;
  readonly point: GeographicPoint;
  readonly sample: PixelSample | null;
  readonly state: ReadingState;
  readonly layerTitle: string;
}

/** Orthophoto viewer with interactive query of raster values and flight results. */
@Component({
  selector: 'app-map-viewer',
  imports: [
    FloatingPixelPanel,
    CoordinateBar,
    Icon,
    FlightSelector,
    ImagePanel,
    ChatPanel,
    ConsistencyPanel,
    ProjectPanel,
    LayerSelector,
    ProjectUpload,
    ReportPreview,
    VectorFeaturePanel,
    TranslatePipe,
  ],
  providers: [MapService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './map-viewer.html',
  styleUrl: './map-viewer.scss',
})
export class MapViewer implements AfterViewInit, OnDestroy {

  private readonly layersApi = inject(LayersApi);
  private readonly pixelApi = inject(PixelApi);
  private readonly reportsApi = inject(ReportsApi);
  private readonly projectsApi = inject(ProjectsApi);
  private readonly toasts = inject(ToastStore);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly map = inject(MapService);

  protected readonly activeProject = inject(ActiveProjectStore);

  /** Route parameter `/viewer/:slug`, bound by withComponentInputBinding(). */
  readonly slug = input<string | undefined>(undefined);

  /** `/viewer?project=7`: opens that project on entering. */
  readonly projectFromUrl = input<string | undefined>(undefined, { alias: 'project' });
  /** The parameter applies ONCE: closing the project must not reopen it. */
  private projectFromUrlApplied = false;

  private framePending: { summary: boolean; vectors: boolean } | null = null;
  /** The project whose flights, layers and summary THIS view has loaded. */
  private loadedProjectId: number | null = null;

  private readonly mapContainer = viewChild.required<ElementRef<HTMLDivElement>>('mapContainer');

  private readonly activePanelElement = viewChild('activePanel', { read: ElementRef<HTMLElement> });
  private readonly pinnedPanelElements = viewChildren('pinnedPanel', { read: ElementRef<HTMLElement> });
  private readonly imagePanelElement = viewChild('imagePanel', { read: ElementRef<HTMLElement> });
  private readonly featurePanelElement = viewChild('featurePanel', { read: ElementRef<HTMLElement> });

  // ── State ─────────────────────────────────────────────────────────────────
  /** Curated catalog: it is what resolves a `/viewer/:slug` URL. */
  private readonly catalog = signal<readonly LayerSummary[]>([]);
  protected readonly activeLayer = signal<LayerSummary | null>(null);

  protected readonly activeReading = signal<Reading | null>(null);
  protected readonly pinnedReadings = signal<readonly Reading[]>([]);
  protected readonly tracking = signal(false);

  protected readonly cursorReading = signal<CursorReading | null>(null);
  protected readonly measureMode = signal<MeasureMode>(null);
  protected readonly sidePanelOpen = signal(!(isWideScreen() && panelHiddenByUser()));

  protected readonly session = inject(SessionStore);
  /** The open project can be changed by whoever is here (its owner or the admin). */
  protected readonly editable = computed(() => this.activeProject.project()?.canEdit ?? false);
  protected readonly tabs = signal(TABS);
  /** An empty project of one's own opens with the upload form unfolded: it is the only thing to do. */
  protected readonly uploadOpen = signal(false);
  protected readonly tab = signal<Tab>('layers');

  protected readonly tabCount = computed<Record<Tab, number | null>>(() => ({
    layers: this.layers().length + this.vectorLayers().length,
    flights: this.flights().length,
  }));

  // ── Flight results ────────────────────────────────────────────────────────
  protected readonly flights = signal<readonly Flight[]>([]);
  protected readonly loadingFlights = signal(true);
  protected readonly activeFlight = signal<Flight | null>(null);
  protected readonly selectedImage = signal<SelectedImage | null>(null);
  protected readonly totalPoints = signal<number | null>(null);
  protected readonly failedImages = signal(0);
  protected readonly chatOpen = signal(false);

  /** Flight the chat talks about. */
  protected readonly chatFlight = signal<Flight | null>(null);

  /** Card of the project: where it is, what it has and whether there is a chat. */
  protected readonly summary = signal<ProjectSummaryEntity | null>(null);
  /** Opacity of the visible raster, 0–1: lowered to compare it with the satellite or the palms. */
  protected readonly rasterOpacity = signal(1);

  /** Is there anything to ask about? */
  protected readonly hasReports = computed(
    () => this.summary()?.chat.available ?? this.flights().some((f) => chatReady(f)),
  );

  /** PDF uploaded and read, waiting for the user to review and confirm it. */
  protected readonly preview = signal<ReportPreviewEntity | null>(null);
  protected readonly confirmingPreview = signal(false);
  /** Flight from which replacing the report was asked (to warn if the PDF is of another). */
  protected readonly expectedPreviewFlight = signal<string | null>(null);

  /** URL of page N of the open preview. */
  protected readonly previewPageUrl = (page: number): string => {
    const preview = this.preview();
    const project = this.activeProject.project();
    return preview && project ? this.projectsApi.previewPageUrl(project.id, preview.token, page) : '';
  };

  /** What is missing to have a chat. It is shown when trying to open it without one. */
  protected readonly noChatReason = computed(
    () => this.summary()?.chat.message ?? this.translate.instant('viewer.chat-needs-report'),
  );
  protected readonly uploadingReport = signal<number | null>(null);
  protected readonly validation = signal<Validation | null>(null);
  protected readonly projects = signal<readonly Project[]>([]);

  /** Layers of the open project, brought from the SERVER. */
  protected readonly layers = signal<readonly ProjectLayer[]>([]);
  protected readonly loadingLayers = signal(false);

  /** Vector layers (KML) of the open project, and which ones are on the map. */
  protected readonly vectorLayers = signal<readonly VectorLayer[]>([]);
  protected readonly visibleVectors = signal<ReadonlySet<string>>(new Set());
  protected readonly selectedFeature = signal<SelectedFeature | null>(null);
  /** Palms per species of the visible inventories (Telepalma KML), by slug. */
  protected readonly vectorSpecies = signal<ReadonlyMap<string, readonly SpeciesCount[]>>(new Map());
  /** Species the user turned off in the legend of each inventory, by slug. */
  protected readonly hiddenSpecies = signal<ReadonlyMap<string, ReadonlySet<string>>>(new Map());
  protected readonly loadingProjects = signal(true);
  protected readonly uploadingToProject = signal(false);
  protected readonly linkingLayer = signal<string | null>(null);

  private measurement: MeasurementTool | null = null;
  private lastCursorReading = 0;
  private nextId = 1;

  private activeOverlay: Overlay | null = null;
  private imageOverlay: Overlay | null = null;
  private featureOverlay: Overlay | null = null;
  private readonly pinnedOverlays = new Map<number, Overlay>();

  /** Every query cancels the previous one still in flight. */
  private readonly queries$ = new Subject<{ point: GeographicPoint; slug: string; id: number }>();

  constructor() {
    this.loadCatalog();
    this.loadProjects();
    this.listenToQueries();

    this.syncLayerFromRoute();
    this.syncActiveOverlay();
    this.syncPinnedOverlays();
    this.syncImageOverlay();
    this.syncFeatureOverlay();
    this.syncSession();
  }

  private syncSession(): void {
    let previous: string | null | undefined;
    effect(() => {
      const id = this.session.user()?.id ?? null;
      const ready = this.session.canPublish();
      const key = `${id}|${ready}`;
      if (previous !== undefined && previous !== key) {
        untracked(() => this.loadProjects());
      }
      previous = key;
    });
  }

  ngAfterViewInit(): void {
    this.map.create(this.mapContainer().nativeElement);

    const instance = this.map.instance;
    if (instance) {
      this.measurement = new MeasurementTool(instance);
    }

    this.listenToMap();

    // If the layer had been selected before the map existed.
    const active = this.activeLayer();
    if (active) {
      this.map.mountRaster(active);
      this.map.fit(active);
    }
  }

  ngOnDestroy(): void {
    // The map is released by MapService, which is destroyed with this component.
    this.measurement?.destroy();
  }

  private t(key: string, params?: object): string {
    return this.translate.instant(key, params);
  }

  // ── Map events ────────────────────────────────────────────────────────────

  private listenToMap(): void {
    this.map.clicks$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((point) => this.onClick(point));

    this.map.moves$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((point) => this.onPointerMove(point));

    // A KML whose GeoJSON did not arrive: the service already removed it.
    this.map.vectorFailed$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((slug) => {
        this.visibleVectors.update((visible) => this.without(visible, slug));
        this.toasts.error(this.t('viewer.vector-failed'));
      });

    // The features of a KML arrived: if it is a palm inventory, its legend.
    this.map.vectorLoaded$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ slug, species }) => {
        if (species && this.visibleVectors().has(slug)) {
          this.vectorSpecies.update((all) => new Map(all).set(slug, species));
        }
      });

    // Live tracking: a branch apart from the clicks, with its own wait.
    this.map.moves$
      .pipe(
        filter(() => this.tracking() && this.measureMode() === null),
        debounceTime(TRACKING_WAIT),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((point) => this.queryPoint(point, this.activeReading()?.id));
  }

  private onClick(point: GeographicPoint): void {
    // During a measurement, the click belongs to the drawing tool.
    if (this.measureMode() !== null) {
      return;
    }
    // A results point has PRIORITY over the pixel query: if the user hit a mark, they wanted that mark.
    if (this.trySelectImage(point)) {
      return;
    }
    // Then a feature of a KML: a parcel or a well the user pointed at.
    if (this.trySelectFeature(point)) {
      return;
    }
    this.closeFeature();
    this.queryPoint(point);
  }

  /** @returns `true` if the click fell on a feature of a visible vector layer. */
  private trySelectFeature(point: GeographicPoint): boolean {
    const pixel = this.map.pixelOf(point);
    const hit = pixel ? this.map.vectorAt(pixel) : null;
    if (!hit) {
      return false;
    }
    const { name, description, attributes } = hit.feature.getProperties();
    this.map.selectVector(hit.feature);
    this.selectedFeature.set({
      slug: hit.slug,
      layerTitle: this.vectorLayers().find((v) => v.slug === hit.slug)?.title ?? '',
      properties: {
        name: typeof name === 'string' ? name : null,
        description: typeof description === 'string' ? description : null,
        attributes: attributes && typeof attributes === 'object' ? attributes : {},
      },
      coordinate: this.map.toViewCoordinate(point),
    });
    // Two panels on the same point cover each other and neither can be read.
    this.activeReading.set(null);
    this.selectedImage.set(null);
    return true;
  }

  protected closeFeature(): void {
    this.selectedFeature.set(null);
    this.map.selectVector(null);
  }

  /** @returns `true` if the click fell on a results point. */
  private trySelectImage(point: GeographicPoint): boolean {
    if (!this.map.hasResults) {
      return false;
    }
    const pixel = this.map.pixelOf(point);
    const feature = pixel ? this.map.resultAt(pixel) : null;
    if (!feature) {
      return false;
    }

    const properties = feature.getProperties() as ImageProperties;
    // The geometry lives in the CRS of the view; the panel shows degrees.
    const geometry = feature.getGeometry();
    const coordinate = geometry && 'getCoordinates' in geometry
      ? (geometry as { getCoordinates(): Coordinate }).getCoordinates()
      : this.map.toViewCoordinate(point);
    const [lon, lat] = toLonLat(coordinate, VIEW_CRS);
    this.selectedImage.set({ properties, lon, lat, coordinate });
    this.activeReading.set(null);
    this.closeFeature();
    return true;
  }

  protected closeImage(): void {
    this.selectedImage.set(null);
  }

  private onPointerMove(point: GeographicPoint): void {
    const now = Date.now();
    if (now - this.lastCursorReading < CURSOR_READING_INTERVAL) {
      return;
    }
    this.lastCursorReading = now;

    this.cursorReading.set({ lon: point.lon, lat: point.lat, utm: toUtm(point.lon, point.lat) });
  }

  // ── Pixel query ───────────────────────────────────────────────────────────

  /** Opens (or updates) the floating panel at a point. */
  private queryPoint(point: GeographicPoint, reuseId?: number): void {
    const layer = this.activeLayer();
    const id = reuseId ?? this.nextId++;
    const coordinate = this.map.toViewCoordinate(point);

    if (!layer) {
      this.activeReading.set({
        id,
        coordinate,
        point,
        sample: this.noDataSample(point),
        state: 'ready',
        layerTitle: '',
      });
      return;
    }

    this.activeReading.set({
      id,
      coordinate,
      point,
      sample: this.activeReading()?.id === id ? this.activeReading()!.sample : null,
      state: 'loading',
      layerTitle: layer.title,
    });

    this.queries$.next({ point, slug: layer.slug, id });
  }

  /** `switchMap` discards the answer of a previous query when another arrives. */
  private listenToQueries(): void {
    this.queries$
      .pipe(
        switchMap(({ slug, point, id }) =>
          this.pixelApi.getSample(slug, point.lon, point.lat).pipe(
            // The interceptor already notifies with a toast; here it is only shown in the panel.
            catchError(() => of(null)),
            tap((sample) => this.applyResult(id, sample)),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private applyResult(id: number, sample: PixelSample | null): void {
    const current = this.activeReading();
    // The reading may have been closed or pinned while the answer travelled.
    if (!current || current.id !== id) {
      return;
    }
    this.activeReading.set({
      ...current,
      sample: sample ?? current.sample,
      state: sample ? 'ready' : 'error',
    });
  }

  /** Sample composed in the client for a point without a layer to query. */
  private noDataSample(point: GeographicPoint): PixelSample {
    const utm = toUtm(point.lon, point.lat);
    return {
      slug: '',
      coordinate: {
        wgs84: { lon: point.lon, lat: point.lat },
        utm: { zone: utm.designation, easting: utm.easting, northing: utm.northing, epsg: utm.epsg },
      },
      noData: true,
      bands: [],
      color: null,
      queriedAt: new Date().toISOString(),
    };
  }

  // ── Floating panel ────────────────────────────────────────────────────────

  protected closeActiveReading(): void {
    this.activeReading.set(null);
  }

  protected toggleTracking(active: boolean): void {
    this.tracking.set(active);
    if (active) {
      this.toasts.info(this.t('viewer.tracking-on'));
    }
  }

  protected pinActiveReading(pin: boolean): void {
    const reading = this.activeReading();
    if (!pin || !reading || reading.state !== 'ready') {
      return;
    }
    this.pinnedReadings.update((pinned) => [...pinned, reading]);
    this.activeReading.set(null);
  }

  protected closePinned(id: number): void {
    this.pinnedReadings.update((pinned) => pinned.filter((r) => r.id !== id));
  }

  // ── Sync with the OpenLayers overlays ─────────────────────────────────────

  /** Anchors the active panel. */
  private syncActiveOverlay(): void {
    effect(() => {
      const reading = this.activeReading();
      const element = this.activePanelElement()?.nativeElement;

      if (!reading || !element) {
        if (this.activeOverlay) {
          this.map.removeOverlay(this.activeOverlay);
          this.activeOverlay = null;
        }
        return;
      }

      this.activeOverlay ??= this.map.createOverlay(element, this.positioningFor(reading.coordinate));
      if (!this.activeOverlay) {
        return;
      }
      this.map.placeOverlay(this.activeOverlay, reading.coordinate, this.positioningFor(reading.coordinate));
    });
  }

  private syncPinnedOverlays(): void {
    effect(() => {
      const readings = this.pinnedReadings();
      const elements = this.pinnedPanelElements();

      // Removes the overlays whose reading is gone.
      const alive = new Set(readings.map((r) => r.id));
      for (const [id, overlay] of this.pinnedOverlays) {
        if (!alive.has(id)) {
          this.map.removeOverlay(overlay);
          this.pinnedOverlays.delete(id);
        }
      }

      // Creates the missing ones.
      readings.forEach((reading, index) => {
        const element = elements[index]?.nativeElement;
        if (!element || this.pinnedOverlays.has(reading.id)) {
          return;
        }
        const overlay = this.map.createOverlay(element, this.positioningFor(reading.coordinate));
        if (!overlay) {
          return;
        }
        this.map.placeOverlay(overlay, reading.coordinate, this.positioningFor(reading.coordinate));
        this.pinnedOverlays.set(reading.id, overlay);
      });
    });
  }

  /** Anchors the panel of the image, like the pixel panels. */
  private syncImageOverlay(): void {
    effect(() => {
      const selection = this.selectedImage();
      const element = this.imagePanelElement()?.nativeElement;

      if (!selection || !element) {
        if (this.imageOverlay) {
          this.map.removeOverlay(this.imageOverlay);
          this.imageOverlay = null;
        }
        return;
      }

      this.imageOverlay ??= this.map.createOverlay(element, this.positioningFor(selection.coordinate));
      if (!this.imageOverlay) {
        return;
      }
      this.map.placeOverlay(this.imageOverlay, selection.coordinate, this.positioningFor(selection.coordinate));
    });
  }

  /** Anchors the panel of a KML feature, like the other panels. */
  private syncFeatureOverlay(): void {
    effect(() => {
      const selection = this.selectedFeature();
      const element = this.featurePanelElement()?.nativeElement;

      if (!selection || !element) {
        if (this.featureOverlay) {
          this.map.removeOverlay(this.featureOverlay);
          this.featureOverlay = null;
        }
        return;
      }

      this.featureOverlay ??= this.map.createOverlay(element, this.positioningFor(selection.coordinate));
      if (!this.featureOverlay) {
        return;
      }
      this.map.placeOverlay(this.featureOverlay, selection.coordinate, this.positioningFor(selection.coordinate));
    });
  }

  /** Auto-flip: the panel opens towards the side with room. */
  private positioningFor(coordinate: Coordinate): Positioning {
    const pixel = this.map.toPixel(coordinate);
    const size = this.map.size();

    if (!pixel || !size) {
      return 'bottom-left';
    }

    const horizontal = size[0] < NARROW_MAP_PX ? 'center' : pixel[0] > size[0] / 2 ? 'right' : 'left';
    const vertical = pixel[1] < size[1] / 2 ? 'top' : 'bottom';

    return `${vertical}-${horizontal}` as Positioning;
  }

  // ── Catalog and active layer ──────────────────────────────────────────────

  private loadCatalog(): void {
    this.layersApi
      .getAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (layers) => this.catalog.set(layers),
        error: () => this.catalog.set([]),
      });
  }

  private syncLayerFromRoute(): void {
    effect(() => {
      const routeSlug = this.slug();
      if (!routeSlug) {
        return;
      }
      const found = this.catalog().find((l) => l.slug === routeSlug);
      if (found && found.slug !== this.activeLayer()?.slug) {
        this.activateLayer(found);
      }
    });
  }

  /** Mounts a layer of the project. */
  protected onLayerSelected(layer: ProjectLayer | null): void {
    if (layer === null) {
      this.deactivateLayer();
      return;
    }
    this.activateLayer(layer);
  }

  private activateLayer(layer: LayerSummary): void {
    this.activeLayer.set(layer);
    this.activeReading.set(null);
    this.map.mountRaster(layer);
    this.map.setRasterOpacity(this.rasterOpacity());
    this.map.fit(layer);
  }

  protected onRasterOpacity(opacity: number): void {
    this.rasterOpacity.set(opacity);
    this.map.setRasterOpacity(opacity);
  }

  private deactivateLayer(): void {
    this.activeLayer.set(null);
    this.activeReading.set(null);
    this.map.unmountRaster();
    void this.router.navigate(['/viewer']);
  }

  // ── Projects ──────────────────────────────────────────────────────────────

  /** Identifier of the active project. `0` means «none». */
  protected projectId(): number {
    return this.activeProject.id() ?? 0;
  }

  /** Loads the list and, if one was remembered, reopens it. */
  private loadProjects(reopenId?: number): void {
    this.projectsApi
      .getAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (projects) => {
          this.projects.set(projects);
          this.loadingProjects.set(false);

          const requested = this.projectFromUrlApplied ? NaN : Number(this.projectFromUrl());
          if (!this.projectFromUrlApplied && this.projectFromUrl() !== undefined) {
            this.projectFromUrlApplied = true;
            // Removed from the URL: reloading the page must not «reopen» it.
            void this.router.navigate([], { queryParams: { project: null },
                                            queryParamsHandling: 'merge', replaceUrl: true });
          }
          const wanted = reopenId
            ?? (Number.isInteger(requested) && requested > 0 ? requested : null)
            ?? this.activeProject.id()
            ?? this.activeProject.rememberedId();
          const found = projects.find((p) => p.id === wanted);

          if (found) {
            this.activeProject.refresh(found);
            if (this.loadedProjectId !== found.id) {
              this.openProject(found);
            }
          } else if (wanted !== null && this.activeProject.id() !== null) {
            // The active project no longer exists: someone deleted it.
            this.closeProject();
          }
        },
        error: () => {
          this.projects.set([]);
          this.loadingProjects.set(false);
        },
      });
  }

  /** Opens a project. */
  protected openProject(project: Project): void {
    this.clearProjectView();
    this.activeProject.activate(project);
    // An empty project only allows one thing: uploading files to it.
    const empty = project.canEdit && project.flights === 0 && project.layers === 0 && !project.vectorLayers;
    this.uploadOpen.set(empty);
    this.tab.set('layers');
    this.loadedProjectId = project.id;
    this.framePending = { summary: true, vectors: true };
    this.loadFlights();
    this.loadLayers();
    this.loadVectorLayers();
    this.loadSummary();
  }

  protected closeProject(): void {
    this.clearProjectView();
    this.activeProject.deactivate();
    this.loadProjects();
  }

  /** Everything that belonged to the previous project is removed from the map and the chat. */
  private clearProjectView(): void {
    this.framePending = null;
    this.loadedProjectId = null;
    this.summary.set(null);
    this.activeFlight.set(null);
    this.chatFlight.set(null);
    this.chatOpen.set(false);
    this.selectedImage.set(null);
    this.validation.set(null);
    this.flights.set([]);
    this.layers.set([]);
    this.activeLayer.set(null);
    this.rasterOpacity.set(1);
    this.map.unmountRaster();
    this.totalPoints.set(null);
    this.failedImages.set(0);
    this.map.unmountResults();
    this.closeFeature();
    this.vectorLayers.set([]);
    this.visibleVectors.set(new Set());
    this.vectorSpecies.set(new Map());
    this.hiddenSpecies.set(new Map());
    this.map.unmountVectors();
  }

  /** Layers of the open project. */
  private loadLayers(): void {
    if (this.projectId() === 0) {
      this.layers.set([]);
      return;
    }
    this.loadingLayers.set(true);
    this.projectsApi
      .getLayers(this.projectId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.layers.set(list);
          this.loadingLayers.set(false);
        },
        error: () => {
          this.layers.set([]);
          this.loadingLayers.set(false);
        },
      });
  }

  /** Vector layers (KML) of the open project. */
  private loadVectorLayers(show?: string): void {
    const projectId = this.projectId();
    if (projectId === 0) {
      this.vectorLayers.set([]);
      return;
    }
    this.projectsApi
      .getVectorLayers(projectId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.vectorLayers.set(list);
          const alive = new Set(list.map((v) => v.slug));
          for (const slug of this.visibleVectors()) {
            if (!alive.has(slug)) {
              this.hideVector(slug);
            }
          }
          const uploaded = list.find((v) => v.slug === show);
          if (uploaded && !this.visibleVectors().has(uploaded.slug)) {
            this.onToggleVector(uploaded);
          }
          this.frameWhenReady('vectors');
        },
        error: () => {
          this.vectorLayers.set([]);
          this.frameWhenReady('vectors');
        },
      });
  }

  /** Shows or hides a vector layer. The others, and the orthophoto, stay as they are. */
  protected onToggleVector(layer: VectorLayer): void {
    if (this.visibleVectors().has(layer.slug)) {
      this.hideVector(layer.slug);
      return;
    }
    this.visibleVectors.update((visible) => new Set(visible).add(layer.slug));
    this.map.mountVector(layer.slug, this.projectsApi.vectorFeaturesUrl(this.projectId(), layer.slug),
                         true);
  }

  private hideVector(slug: string): void {
    if (this.selectedFeature()?.slug === slug) {
      this.closeFeature();
    }
    this.map.unmountVector(slug);
    this.visibleVectors.update((visible) => this.without(visible, slug));
    // Shown again, it starts with every species on: what the user expects of a layer they just turned on.
    this.vectorSpecies.update((all) => this.withoutKey(all, slug));
    this.hiddenSpecies.update((all) => this.withoutKey(all, slug));
  }

  /** Every species of an inventory on again. */
  protected onResetPalms(slug: string): void {
    this.hiddenSpecies.update((all) => this.withoutKey(all, slug));
    this.map.setHiddenSpecies(slug, new Set());
  }

  /** Turns a species of an inventory on or off, from its legend. */
  protected onToggleSpecies(change: { slug: string; species: string }): void {
    const hidden = new Set(this.hiddenSpecies().get(change.slug) ?? []);
    if (hidden.has(change.species)) {
      hidden.delete(change.species);
    } else {
      hidden.add(change.species);
    }
    this.hiddenSpecies.update((all) => new Map(all).set(change.slug, hidden));
    this.map.setHiddenSpecies(change.slug, hidden);

    // The open panel would talk about a palm that is no longer on the map.
    const open = this.selectedFeature();
    if (open?.slug === change.slug && hidden.has(speciesOf(open.properties.attributes)?.key ?? '')) {
      this.closeFeature();
    }
  }

  private withoutKey<V>(map: ReadonlyMap<string, V>, key: string): ReadonlyMap<string, V> {
    if (!map.has(key)) {
      return map;
    }
    const copy = new Map(map);
    copy.delete(key);
    return copy;
  }

  private without(set: ReadonlySet<string>, value: string): ReadonlySet<string> {
    const copy = new Set(set);
    copy.delete(value);
    return copy;
  }

  private loadSummary(): void {
    if (this.projectId() === 0) {
      return;
    }
    this.projectsApi
      .getSummary(this.projectId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (summary) => {
          this.summary.set(summary);
          this.frameWhenReady('summary');
        },
        // The interceptor already notifies. Without a card, the panel stays usable.
        error: () => {
          this.summary.set(null);
          this.frameWhenReady('summary');
        },
      });
  }

  /** Frames the map over all the layers of the project: rasters and KML. */
  protected fitProject(): void {
    const extent = unionExtent([this.summary()?.extent, ...this.vectorLayers().map((v) => v.extent)]);
    if (extent) {
      this.map.fitArea(extent);
    }
  }

  /** Marks one answer as arrived and frames the project once both are in. */
  private frameWhenReady(part: 'summary' | 'vectors'): void {
    if (!this.framePending) {
      return;
    }
    this.framePending[part] = false;
    if (!this.framePending.summary && !this.framePending.vectors) {
      this.framePending = null;
      this.fitProject();
    }
  }

  /** Uploads the report, the layer, or both. */
  protected onUploadToProject(files: UploadFiles): void {
    const project = this.activeProject.project();
    if (!project) {
      return;
    }
    if (files.report) {
      // The PDF is NEVER registered directly: first it is seen and confirmed.
      this.previewReport(files.report, null);
    }
    if (!files.layer) {
      return;
    }
    this.uploadingToProject.set(true);

    this.projectsApi
      .upload(project.id, null, files.layer, files.type)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.uploadingToProject.set(false);
          result.notes.forEach((n) => this.toasts.info(n));
          this.loadSummary();

          if (result.layer?.kind === 'VECTOR') {
            this.loadVectorLayers(result.layer.slug);
            this.tab.set('layers');
          } else if (result.layer) {
            this.loadLayers();
            this.tab.set('layers');
          }
          this.loadFlights();
          this.loadProjects(project.id);
        },
        error: (error: unknown) => {
          this.uploadingToProject.set(false);
          this.notifyRejection(error, this.t('viewer.upload-failed'));
        },
      });
  }

  /** Shows the rejection the interceptor leaves without notice (404, 413, 415, 422). */
  private notifyRejection(error: unknown, fallback: string): void {
    const status = (error as { status?: number })?.status;
    if (status !== undefined && REJECTIONS_WITH_MESSAGE.has(status)) {
      this.toasts.error(this.toasts.errorMessage(error, fallback));
    }
  }

  // ── Flights ───────────────────────────────────────────────────────────────

  private loadFlights(): void {
    if (this.projectId() === 0) {
      this.flights.set([]);
      this.loadingFlights.set(false);
      return;
    }
    this.loadingFlights.set(true);
    this.reportsApi
      .getFlights(this.projectId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (flights) => {
          this.flights.set(flights);
          this.loadingFlights.set(false);
        },
        error: () => {
          // The interceptor already notifies.
          this.flights.set([]);
          this.loadingFlights.set(false);
        },
      });
  }

  /** Uploads the PDF of a flight. */
  protected onUploadReport(event: { flight: Flight; file: File }): void {
    this.previewReport(event.file, event.flight);
  }

  // ── Preview of the PDF ────────────────────────────────────────────────────

  /** Uploads the PDF to the waiting area and opens its preview. */
  private previewReport(file: File, expectedFlight: Flight | null): void {
    const project = this.activeProject.project();
    if (!project) {
      return;
    }
    this.uploadingReport.set(expectedFlight?.flightId ?? null);
    this.uploadingToProject.set(true);
    this.projectsApi
      .createPreview(project.id, file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (preview) => {
          this.uploadingReport.set(null);
          this.uploadingToProject.set(false);
          this.expectedPreviewFlight.set(expectedFlight?.flightCode ?? null);
          this.preview.set(preview);
        },
        error: (error: unknown) => {
          this.uploadingReport.set(null);
          this.uploadingToProject.set(false);
          this.notifyRejection(error, this.t('viewer.report-unreadable'));
        },
      });
  }

  protected confirmPreview(): void {
    const preview = this.preview();
    const project = this.activeProject.project();
    if (!preview || !project) {
      return;
    }
    this.confirmingPreview.set(true);
    this.projectsApi
      .confirmPreview(project.id, preview.token)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.confirmingPreview.set(false);
          this.preview.set(null);
          result.notes.forEach((n) => this.toasts.info(n));
          this.toasts.info(this.t('viewer.report-confirmed'));
          this.tab.set('flights');
          this.loadFlights();
          this.loadSummary();
          this.loadProjects(project.id);
          if (result.flightId !== null) {
            this.waitForProcessing(result.flightId);
          }
        },
        error: (error: unknown) => {
          this.confirmingPreview.set(false);
          // 404: the preview expired. It is closed so the user chooses the PDF again.
          if ((error as { status?: number })?.status === 404) {
            this.preview.set(null);
          }
          this.notifyRejection(error, this.t('viewer.confirm-failed'));
        },
      });
  }

  protected discardPreview(): void {
    const preview = this.preview();
    const project = this.activeProject.project();
    this.preview.set(null);
    if (preview && project) {
      // If it already expired, the server answers 404 and there is nothing else to do.
      this.projectsApi.discardPreview(project.id, preview.token)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ error: () => undefined });
    }
  }

  /** Polls the status until the extraction finishes. */
  private waitForProcessing(flightId: number, attempt = 0): void {
    // Extracting takes seconds; indexing (embeddings on CPU), up to a minute.
    if (attempt > 90) {
      this.toasts.info(this.t('viewer.still-processing'));
      return;
    }
    setTimeout(() => {
      this.reportsApi
        .getReportStatus(this.projectId(), flightId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (detail) => {
            const indexing = detail.status === 'READY'
              && (detail.indexStatus === 'PENDING' || detail.indexStatus === 'INDEXING');
            if (detail.status === 'PENDING' || detail.status === 'PROCESSING' || indexing) {
              if (detail.status === 'READY' && attempt > 0 && !this.flights().some(
                (f) => f.flightId === flightId && f.reportStatus === 'READY')) {
                // Extracted: the points can already be seen while the index finishes.
                this.loadFlights();
              }
              this.waitForProcessing(flightId, attempt + 1);
              return;
            }
            this.loadFlights();
            this.loadLayers();
            this.loadSummary();
            this.notifyWarnings(detail);
            const active = this.activeFlight();
            if (active?.flightId === flightId) {
              this.loadValidation(active);
            }
          },
          error: () => this.loadFlights(),
        });
    }, 800);
  }

  /** Cross validation. */
  private notifyWarnings(detail: ReportDetail): void {
    if (detail.status === 'FAILED') {
      this.toasts.error(this.t(detail.errorCode === 'UNKNOWN_TEMPLATE'
        ? 'viewer.unknown-template'
        : 'viewer.report-failed'));
      return;
    }

    const mismatch = (detail.warnings ?? [])
      .find((w) => w.detail && 'pdf_flight_code' in w.detail);
    if (mismatch) {
      this.toasts.error(mismatch.message);
      return;
    }

    const unreadable = (detail.warnings ?? []).filter((w) => w.code === 'UNREADABLE_FIELD').length;
    this.toasts.info(unreadable > 0
      ? this.t('viewer.report-processed-unreadable', { count: unreadable })
      : this.t('viewer.report-processed'));
    // What the user was waiting for: with the report indexed they can already ask.
    if (detail.chatAvailable ?? true) {
      this.toasts.success(this.t('viewer.chat-ready'));
    } else if (detail.chatReason) {
      this.toasts.warning(detail.chatReason);
    }
  }

  /** Is the published layer the one the report describes? */
  private loadValidation(flight: Flight): void {
    this.validation.set(null);
    this.reportsApi
      .getValidation(this.projectId(), flight.flightId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (v) => {
          this.validation.set(v);
          const severe = v.findings.find((f) => f.severity === 'SEVERE');
          if (severe) {
            this.toasts.error(severe.message);
          }
        },
        error: () => this.validation.set(null),
      });
  }

  protected onLinkLayer(slug: string): void {
    const flight = this.activeFlight();
    if (!flight) {
      return;
    }
    this.linkingLayer.set(slug);
    this.reportsApi
      .linkLayer(this.projectId(), flight.flightId, slug)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.linkingLayer.set(null);
          this.toasts.info(this.t('viewer.layer-linked'));
          this.loadLayers();
          this.loadValidation(flight);
        },
        error: (error: unknown) => {
          this.linkingLayer.set(null);
          this.notifyRejection(error, this.t('viewer.link-failed'));
        },
      });
  }

  protected onFlightSelected(flight: Flight | null): void {
    this.selectedImage.set(null);
    this.totalPoints.set(null);
    this.failedImages.set(0);

    if (flight === null) {
      this.activeFlight.set(null);
      this.validation.set(null);
      this.map.unmountResults();
      return;
    }

    this.activeFlight.set(flight);
    if (chatReady(flight)) {
      this.chatFlight.set(flight);
    }
    this.loadValidation(flight);
    this.listenToResultsLoad();
    this.map.mountResults(this.reportsApi.resultsUrl(this.projectId(), flight.flightId));
  }

  private listenToResultsLoad(): void {
    this.map.resultsLoaded$
      .pipe(take(1), takeUntilDestroyed(this.destroyRef))
      .subscribe((count) => {
        if (count === null) {
          this.toasts.error(this.t('viewer.results-failed'));
          this.activeFlight.set(null);
          this.map.unmountResults();
          return;
        }
        this.totalPoints.set(count.total);
        this.failedImages.set(count.failed);
      });
  }

  // ── Chat ──────────────────────────────────────────────────────────────────

  /** Without a processed report there is no chat, and it is said why. */
  protected tryOpenChat(): void {
    if (!this.hasReports()) {
      this.toasts.info(this.noChatReason());
      return;
    }
    this.openChat();
  }

  /** Opens the chat without requiring a flight to be chosen first. */
  protected openChat(): void {
    if (!this.chatFlight()) {
      const queryable = this.flights().filter((f) => chatReady(f));
      const active = this.activeFlight();
      this.chatFlight.set(
        chatReady(active) ? active
          : queryable.length === 1 ? queryable[0]
          : null,
      );
    }
    this.chatOpen.set(true);
  }

  /** Choice made INSIDE the chat. `null` goes back to the list. */
  protected onChatFlightChosen(flight: Flight | null): void {
    this.chatFlight.set(flight);
    if (flight && flight.flightId !== this.activeFlight()?.flightId) {
      this.onFlightSelected(flight);
    }
  }

  protected closeChat(): void {
    this.chatOpen.set(false);
  }

  /** Chat → map link. */
  protected flyToPoint(point: AnswerPoint): void {
    this.map.flyTo({ lon: point.lon, lat: point.lat });

    if (!this.map.hasResults) {
      return;
    }
    const feature = this.map.resultByIndex(point.imageIndex);
    if (feature) {
      this.selectedImage.set({
        properties: feature.getProperties() as ImageProperties,
        lon: point.lon,
        lat: point.lat,
        coordinate: this.map.toViewCoordinate({ lon: point.lon, lat: point.lat }),
      });
    }
  }

  // ── Measurement and panel ─────────────────────────────────────────────────

  protected toggleMeasurement(mode: Exclude<MeasureMode, null>): void {
    const next = this.measureMode() === mode ? null : mode;
    this.measureMode.set(next);
    this.measurement?.activate(next);
  }

  protected clearMeasurement(): void {
    this.measureMode.set(null);
    this.measurement?.clear();
  }

  /** Left/right arrows between tabs, as the ARIA tabs pattern says. */
  protected onTabsKeydown(event: KeyboardEvent): void {
    const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!offset) {
      return;
    }
    event.preventDefault();
    const tabs = this.tabs();
    const index = tabs.findIndex((t) => t.id === this.tab());
    const next = tabs[(index + offset + tabs.length) % tabs.length];
    this.tab.set(next.id);
    queueMicrotask(() => document.getElementById(`tab-${next.id}`)?.focus());
  }

  /** On a tablet or a phone the panel is a drawer: Esc or the backdrop close it. */
  protected closePanelIfFloating(): void {
    if (window.innerWidth < FIXED_PANEL_WIDTH && this.sidePanelOpen()) {
      this.sidePanelOpen.set(false);
    }
  }

  protected toggleSidePanel(): void {
    this.sidePanelOpen.update((open) => !open);
    if (isWideScreen()) {
      rememberPanelHidden(!this.sidePanelOpen());
    }
    setTimeout(() => this.map.updateSize(), 270);
  }
}
