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
import { LayerSummary } from '../../../../catalog/domain/model/raster-layer.entity';
import { LayersApi } from '../../../../catalog/infrastructure/layers-api';
import { ActiveProjectStore } from '../../../../projects/application/active-project.store';
import {
  CreateProject,
  Project,
  ProjectLayer,
  ProjectNarrative,
  ProjectSummary as ProjectSummaryEntity,
  ReportPreview as ReportPreviewEntity,
} from '../../../../projects/domain/model/project.entity';
import { ProjectsApi } from '../../../../projects/infrastructure/projects-api';
import { LayerSelector } from '../../../../projects/presentation/components/layer-selector/layer-selector';
import { ProjectPanel } from '../../../../projects/presentation/components/project-panel/project-panel';
import { ProjectSummary } from '../../../../projects/presentation/components/project-summary/project-summary';
import {
  ProjectUpload,
  UploadFiles,
} from '../../../../projects/presentation/components/project-upload/project-upload';
import { ReportPreview } from '../../../../projects/presentation/components/report-preview/report-preview';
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
import { ToastStore } from '../../../../shared/application/toast.store';
import { toUtm } from '../../../../shared/infrastructure/geo/utm';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { VIEW_CRS } from '../../../infrastructure/map.factory';
import { GeographicPoint, MapService } from '../../../infrastructure/map.service';
import { MeasureMode, MeasurementTool } from '../../../infrastructure/measurement-tool';
import { CoordinateBar, CursorReading } from '../../components/coordinate-bar/coordinate-bar';

/** Milliseconds between readings of the cursor coordinates (~25 per second). */
const CURSOR_READING_INTERVAL = 40;

/**
 * Wait before querying in tracking mode.
 *
 * <p>Not a fine tuning but a hard constraint: the backend applies a quota of 120
 * requests per minute and per IP (`APP_RATE_LIMIT_CAPACITY`), i.e. 2/s. Querying
 * on every `pointermove` —dozens per second— would exhaust it in seconds and the
 * viewer would start receiving 429. With `debounceTime` it only queries when the
 * cursor STOPS, which bounds the pace to ~1 request per second in real use.
 */
const TRACKING_WAIT = 300;

/**
 * Codes the interceptor leaves without a notice so that whoever made the request
 * writes them: they are precisely the ones explaining what to fix.
 */
const REJECTIONS_WITH_MESSAGE = new Set([404, 413, 415, 422]);

/** Tabs of the management panel of an open project. */
export type Tab = 'summary' | 'layers' | 'flights' | 'upload';

const TABS: readonly { readonly id: Tab; readonly icon: string }[] = [
  { id: 'summary', icon: 'dashboard' },
  { id: 'layers', icon: 'layers' },
  { id: 'flights', icon: 'flight' },
  { id: 'upload', icon: 'upload_file' },
];

/**
 * Below this width the panel stops being a fixed column and becomes a drawer over
 * the map: on a tablet or a phone, a 380 px column would leave the map —which is
 * the content— reduced to a strip.
 */
const FIXED_PANEL_WIDTH = 1024;

/** An image of the flight selected on the map. */
interface SelectedImage {
  readonly properties: ImageProperties;
  readonly lon: number;
  readonly lat: number;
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

/**
 * Orthophoto viewer with interactive query of raster values and flight results.
 *
 * <p><strong>What it does.</strong> The `ol/Map`, its layers and its handlers live
 * in {@link MapService}: here only the interface state is coordinated and map
 * events are translated into API calls. Measurement lives in {@link MeasurementTool}.
 *
 * <p><strong>One project at a time.</strong> The user chooses it and
 * {@link ActiveProjectStore} keeps it, guaranteeing it is ONLY one.
 *
 * <p>Zoneless: OpenLayers handlers run outside Angular. Writing the result into
 * signals is enough for the view to update.
 */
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
    ProjectSummary,
    LayerSelector,
    ProjectUpload,
    ReportPreview,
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

  /**
   * `/viewer?project=7`: opens that project on entering. The home page uses it to
   * «continue working» without forcing the user to look for it again in the list.
   */
  readonly projectFromUrl = input<string | undefined>(undefined, { alias: 'project' });
  /** The parameter applies ONCE: closing the project must not reopen it. */
  private projectFromUrlApplied = false;

  private readonly mapContainer = viewChild.required<ElementRef<HTMLDivElement>>('mapContainer');

  // `{ read: ElementRef }` is NOT optional here, and omitting it gives no
  // compilation error: when the template reference sits on a COMPONENT
  // —#activePanel does—, viewChild returns the component instance by default, not
  // its ElementRef. The type parameter is accepted as is and `.nativeElement` is
  // `undefined` at run time, so the overlay is never created and the panel never
  // appears. #mapContainer does not need it because it sits on a <div>.
  private readonly activePanelElement = viewChild('activePanel', { read: ElementRef<HTMLElement> });
  private readonly pinnedPanelElements = viewChildren('pinnedPanel', { read: ElementRef<HTMLElement> });
  private readonly imagePanelElement = viewChild('imagePanel', { read: ElementRef<HTMLElement> });

  // ── State ─────────────────────────────────────────────────────────────────
  /** Curated catalog: it is what resolves a `/viewer/:slug` URL. */
  private readonly catalog = signal<readonly LayerSummary[]>([]);
  protected readonly activeLayer = signal<LayerSummary | null>(null);

  protected readonly activeReading = signal<Reading | null>(null);
  protected readonly pinnedReadings = signal<readonly Reading[]>([]);
  protected readonly tracking = signal(false);

  protected readonly cursorReading = signal<CursorReading | null>(null);
  protected readonly measureMode = signal<MeasureMode>(null);
  protected readonly sidePanelOpen = signal(true);

  /**
   * The panel of a project is organized in tabs instead of a long column: each
   * task —see, choose a layer, review flights, upload— has its place, and what is
   * not being used takes no screen.
   */
  protected readonly tabs = TABS;
  protected readonly tab = signal<Tab>('summary');

  protected readonly tabCount = computed<Record<Tab, number | null>>(() => ({
    summary: null,
    layers: this.layers().length,
    flights: this.flights().length,
    upload: null,
  }));

  // ── Flight results ────────────────────────────────────────────────────────
  protected readonly flights = signal<readonly Flight[]>([]);
  protected readonly loadingFlights = signal(true);
  protected readonly activeFlight = signal<Flight | null>(null);
  protected readonly selectedImage = signal<SelectedImage | null>(null);
  protected readonly totalPoints = signal<number | null>(null);
  protected readonly failedImages = signal(0);
  protected readonly chatOpen = signal(false);

  /**
   * Flight the chat talks about.
   *
   * <p>Separate from the one of the LAYER on purpose. People can ask about a flight
   * without having its points painted —and the other way round—, and forcing them
   * to match would mean opening the chat changes what is seen on the map without
   * anyone asking for it.
   */
  protected readonly chatFlight = signal<Flight | null>(null);

  /** Card of the project: where it is, what it has and whether there is a chat. */
  protected readonly summary = signal<ProjectSummaryEntity | null>(null);
  protected readonly narrative = signal<ProjectNarrative | null>(null);
  protected readonly loadingNarrative = signal(false);

  /**
   * Is there anything to ask about?
   *
   * <p>The SERVER says it in the summary, and only while it has not arrived is it
   * deduced from the list of flights. The chat is enabled with a processed report,
   * and that is a rule of the system —the backend enforces it with a 409—, not a
   * decision the browser can make by itself.
   */
  protected readonly hasReports = computed(
    () => this.summary()?.chat.available ?? this.flights().some((f) => chatReady(f)),
  );

  /**
   * PDF uploaded and read, waiting for the user to review and confirm it. While it
   * exists, the preview is shown in a modal dialog.
   */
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
  protected readonly loadingProjects = signal(true);
  protected readonly uploadingToProject = signal(false);
  protected readonly creatingProject = signal(false);
  protected readonly deletingProject = signal(false);
  protected readonly linkingLayer = signal<string | null>(null);

  private measurement: MeasurementTool | null = null;
  private lastCursorReading = 0;
  private nextId = 1;

  private activeOverlay: Overlay | null = null;
  private imageOverlay: Overlay | null = null;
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
    // A results point has PRIORITY over the pixel query: if the user hit a mark,
    // they wanted that mark. Without this precedence, every attempt to open an
    // image would also trigger a raster query and open two overlapping panels.
    if (this.trySelectImage(point)) {
      return;
    }
    this.queryPoint(point);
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
    // Closes the pixel panel: two panels anchored to the same coordinate cover
    // each other and neither can be read.
    this.activeReading.set(null);
    return true;
  }

  protected closeImage(): void {
    this.selectedImage.set(null);
  }

  private onPointerMove(point: GeographicPoint): void {
    // Limits the frequency: pointermove fires dozens of times per second and each
    // signal update triggers a change detection.
    const now = Date.now();
    if (now - this.lastCursorReading < CURSOR_READING_INTERVAL) {
      return;
    }
    this.lastCursorReading = now;

    this.cursorReading.set({ lon: point.lon, lat: point.lat, utm: toUtm(point.lon, point.lat) });
  }

  // ── Pixel query ───────────────────────────────────────────────────────────

  /**
   * Opens (or updates) the floating panel at a point.
   *
   * <p>Without an active layer the server is NOT called and the panel opens anyway
   * saying «No data»: it also shows the coordinates of the clicked point. The
   * sample is composed locally with the same UTM algorithm the backend uses, so
   * the figures match.
   */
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

  /**
   * `switchMap` discards the answer of a previous query when another arrives.
   * Without it, two quick clicks may leave on screen the result of the first one
   * if its answer arrives last.
   */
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

  /**
   * Pinning moves the active reading to the list of pinned ones, so it is no
   * longer replaced by the next query. It is what allows comparing two points.
   */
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

  /**
   * Anchors the active panel. Angular renders the element —with its bindings and
   * without a line of hand built HTML— and here it is only handed to OpenLayers
   * to position it. That separation is what allows keeping `script-src 'self'`
   * without exceptions.
   */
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
      this.activeOverlay.setPositioning(this.positioningFor(reading.coordinate));
      this.activeOverlay.setPosition(reading.coordinate);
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

      // Creates the missing ones. The order of `viewChildren` is the one of the
      // @for, so the index pairs element and reading.
      readings.forEach((reading, index) => {
        const element = elements[index]?.nativeElement;
        if (!element || this.pinnedOverlays.has(reading.id)) {
          return;
        }
        const overlay = this.map.createOverlay(element, this.positioningFor(reading.coordinate));
        if (!overlay) {
          return;
        }
        overlay.setPosition(reading.coordinate);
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
      this.imageOverlay.setPositioning(this.positioningFor(selection.coordinate));
      this.imageOverlay.setPosition(selection.coordinate);
    });
  }

  /**
   * Auto-flip: the panel opens towards the side with room.
   *
   * <p>`positioning` says which corner of the panel rests on the coordinate, so the
   * logic is inverted with respect to intuition: for the panel to grow to the LEFT
   * its RIGHT corner must be anchored. Without this, a click near the right edge
   * opens a panel half outside the window.
   */
  private positioningFor(coordinate: Coordinate): Positioning {
    const pixel = this.map.toPixel(coordinate);
    const size = this.map.size();

    if (!pixel || !size) {
      return 'bottom-left';
    }

    const horizontal = pixel[0] > size[0] / 2 ? 'right' : 'left';
    // Above the point by default; if the point is in the upper half it would not
    // fit, so the panel goes down.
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

  /**
   * Syncs the URL with the catalog layer: /viewer/:slug can be linked from the home
   * page and the card of the layer, and it survives a page reload.
   */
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

  /**
   * Mounts a layer of the project.
   *
   * <p>It is activated with the SAME method as a catalog layer: the server returns
   * both with the same shape precisely so that there is not a single conditional
   * branch telling them apart here.
   */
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
    this.map.fit(layer);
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

  /**
   * Loads the list and, if one was remembered, reopens it.
   *
   * <p>The ID is remembered and not the whole project: its counts change with every
   * upload, and restoring an old copy would show «0 flights» on a project that
   * already has three.
   */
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
            if (this.activeProject.id() !== found.id) {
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

  /**
   * Opens a project. **It closes the previous one without asking**, which is the
   * guarantee that there are never two campaigns mixed on the map or in the chat.
   */
  protected openProject(project: Project): void {
    this.clearProjectView();
    this.activeProject.activate(project);
    // An empty project only allows one thing: uploading files to it.
    this.tab.set(project.flights === 0 && project.layers === 0 ? 'upload' : 'summary');
    this.loadFlights();
    this.loadLayers();
    this.loadSummary();
  }

  protected closeProject(): void {
    this.clearProjectView();
    this.activeProject.deactivate();
    this.loadProjects();
  }

  /** Everything that belonged to the previous project is removed from the map and the chat. */
  private clearProjectView(): void {
    this.summary.set(null);
    this.narrative.set(null);
    this.loadingNarrative.set(false);
    this.activeFlight.set(null);
    this.chatFlight.set(null);
    this.chatOpen.set(false);
    this.selectedImage.set(null);
    this.validation.set(null);
    this.flights.set([]);
    this.layers.set([]);
    this.activeLayer.set(null);
    this.map.unmountRaster();
    this.totalPoints.set(null);
    this.failedImages.set(0);
    this.map.unmountResults();
  }

  protected onCreateProject(project: CreateProject): void {
    this.creatingProject.set(true);
    this.projectsApi
      .create(project)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (created) => {
          this.creatingProject.set(false);
          this.toasts.info(this.t('viewer.project-created', { name: created.name }));
          this.openProject(created);
          this.loadProjects(created.id);
        },
        error: () => this.creatingProject.set(false),
      });
  }

  /**
   * Deletes a project and everything that only existed inside it.
   *
   * <p>If it was the open one, the view is closed BEFORE reloading: leaving it
   * active while the list refreshes would show for an instant the layers and
   * flights of a project that no longer exists.
   */
  protected onDeleteProject(project: Project): void {
    this.deletingProject.set(true);

    this.projectsApi
      .delete(project.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.deletingProject.set(false);
          if (this.activeProject.id() === project.id) {
            this.clearProjectView();
            this.activeProject.deactivate();
          }
          this.toasts.info(result.message);
          this.loadProjects();
        },
        error: () => this.deletingProject.set(false),
      });
  }

  /**
   * Layers of the open project.
   *
   * <p>Reloaded when a project opens, after every upload and after linking a layer
   * to another flight: the server is the one that knows which files it has.
   */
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

  /**
   * Card of the project, and then its prose version.
   *
   * <p>Two requests and not one because their times are not comparable: the card
   * comes from the database at once and is what gets painted; the prose goes
   * through the local language model and takes seconds. Chained, the panel would
   * stay empty all that time.
   *
   * <p>Reloaded after every upload and when a report finishes processing: that is
   * when the chat state changes.
   */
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
          this.loadNarrative(summary);
        },
        // The interceptor already notifies. Without a card, the panel stays usable.
        error: () => this.summary.set(null),
      });
  }

  private loadNarrative(summary: ProjectSummaryEntity): void {
    // If the text has not changed, the narrative already on screen is still valid:
    // the server caches it by that same text.
    if (this.narrative() !== null && this.summary()?.text === summary.text) {
      return;
    }
    this.narrative.set(null);
    this.loadingNarrative.set(true);

    this.projectsApi
      .getNarrative(this.projectId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (narrative) => {
          this.narrative.set(narrative);
          this.loadingNarrative.set(false);
        },
        error: () => this.loadingNarrative.set(false),
      });
  }

  /** Frames the map over all the layers of the project. */
  protected fitProject(): void {
    const extent = this.summary()?.extent;
    if (extent) {
      this.map.fitArea(extent);
    }
  }

  /**
   * Uploads the report, the layer, or both.
   *
   * <p>The flight code is not asked: it comes inside the PDF and the server reads
   * it from there. The notes it returns —flight created, previous report archived,
   * layer not linked— are shown as they come: they are written by whoever knows
   * what happened.
   */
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

          if (result.layer) {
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

  /**
   * Shows the rejection the interceptor leaves without notice (404, 413, 415, 422).
   *
   * <p>They are precisely the ones that say what to fix —the file is too heavy, it
   * is not a usable orthophoto, the PDF does not have the expected template—;
   * without this, the operation failed silently.
   */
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
          // The interceptor already notifies. Here it only stops waiting: the
          // viewer stays fully usable without the reports module, and must not keep
          // a perpetual «loading…».
          this.flights.set([]);
          this.loadingFlights.set(false);
        },
      });
  }

  /**
   * Uploads the PDF of a flight.
   *
   * <p>When finished the list is reloaded; the local state is not corrected by
   * hand: the extraction runs in the background and the server knows the real
   * state. Showing an optimistic READY here would show «with report» on a flight
   * whose template the extractor may end up rejecting.
   */
  protected onUploadReport(event: { flight: Flight; file: File }): void {
    this.previewReport(event.file, event.flight);
  }

  // ── Preview of the PDF ────────────────────────────────────────────────────

  /**
   * Uploads the PDF to the waiting area and opens its preview.
   *
   * <p>Nothing is registered until the user confirms: so they can check, seeing
   * the pages and what was read from them, that it is the report they wanted to
   * upload and of the flight they thought.
   */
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

  /**
   * Polls the status until the extraction finishes.
   *
   * <p>The confirmation answers before the parsing ends. Without this polling the
   * user would see «queued» and would have to reload to find out whether it worked.
   */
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
            // The chat state changes right here: until this moment there was no
            // processed report, and now there may be one.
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

  /**
   * Cross validation.
   *
   * <p>The most important one is the flight code mismatch: it means the report of
   * ANOTHER flight was uploaded, the most expensive error of all because the data
   * goes in perfectly and answers with full confidence about the wrong flight.
   */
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
    // Saying it avoids them having to discover by themselves that the button changed.
    if (detail.chatAvailable ?? true) {
      this.toasts.success(this.t('viewer.chat-ready'));
    } else if (detail.chatReason) {
      this.toasts.warning(detail.chatReason);
    }
  }

  /**
   * Is the published layer the one the report describes?
   *
   * <p>Requested every time a flight is activated and after linking a layer. Not
   * cached: the link may change from another tab, and a stale consistency check is
   * worse than none — it asserts something matches based on a state that no
   * longer exists.
   */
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

  /**
   * The vector source downloads the GeoJSON by itself, so the count cannot be known
   * when mounting the layer: it arrives later, through this channel.
   *
   * <p>`take(1)` because every flight selection subscribes again; without it,
   * changing flight three times would leave three live subscriptions writing over
   * the same signals.
   */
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

  /**
   * Without a processed report there is no chat, and it is said why.
   *
   * <p>The button is not disabled: a turned off control explains nothing and cannot
   * be focused with the keyboard to read its title. Pressing it shows what is
   * missing —the same message the server gives—, which is what the user needs.
   */
  protected tryOpenChat(): void {
    if (!this.hasReports()) {
      this.toasts.info(this.noChatReason());
      return;
    }
    this.openChat();
  }

  /**
   * Opens the chat without requiring a flight to be chosen first.
   *
   * <p>If there is one active on the map, it is inherited: it is what the user is
   * looking at. If not, and there is exactly one queryable flight, it is chosen by
   * itself. With several, the chat itself offers the list.
   */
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
    // Its points are painted too: asking about a flight and seeing another on the
    // map is exactly the confusion the visible scope exists to avoid.
    if (flight && flight.flightId !== this.activeFlight()?.flightId) {
      this.onFlightSelected(flight);
    }
  }

  protected closeChat(): void {
    this.chatOpen.set(false);
  }

  /**
   * Chat → map link.
   *
   * <p>The coordinate is taken from the DATA of the result, never from the text the
   * model wrote: reading it from the prose would mean trusting it was transcribed
   * right, which is exactly what this system does not assume anywhere else.
   */
  protected flyToPoint(point: AnswerPoint): void {
    this.map.flyTo({ lon: point.lon, lat: point.lat });

    if (!this.map.hasResults) {
      return;
    }
    // The panel of the image opens too: flying without highlighting anything would
    // leave the user looking at one point among two hundred alike.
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
    const index = TABS.findIndex((t) => t.id === this.tab());
    const next = TABS[(index + offset + TABS.length) % TABS.length];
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
    // The container changed size: OL must recompute its canvas or the map stays
    // distorted until the next gesture.
    setTimeout(() => this.map.updateSize(), 270);
  }
}
