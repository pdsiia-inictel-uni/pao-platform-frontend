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
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { SessionStore } from '../../../../identity/application/session.store';
import { ActiveProjectStore } from '../../../../projects/application/active-project.store';
import {
  Project,
  ProjectSummary,
  ProjectUpload as UploadResult,
} from '../../../../projects/domain/model/project.entity';
import { ProjectsApi } from '../../../../projects/infrastructure/projects-api';
import { LayerSelector } from '../../../../projects/presentation/components/layer-selector/layer-selector';
import { ProjectPanel } from '../../../../projects/presentation/components/project-panel/project-panel';
import {
  ProjectUpload,
  UploadFiles,
} from '../../../../projects/presentation/components/project-upload/project-upload';
import { ReportPreview } from '../../../../projects/presentation/components/report-preview/report-preview';
import { VectorFeaturePanel } from '../../../../projects/presentation/components/vector-feature-panel/vector-feature-panel';
import { Flight, canUploadReport, chatReady } from '../../../../reports/domain/model/flight.entity';
import { ChatPanel } from '../../../../reports/presentation/components/chat-panel/chat-panel';
import { FlightSelector } from '../../../../reports/presentation/components/flight-selector/flight-selector';
import { ImagePanel } from '../../../../reports/presentation/components/image-panel/image-panel';
import { ToastStore } from '../../../../shared/application/toast.store';
import { unionExtent } from '../../../../shared/domain/model/extent';
import { toUtm } from '../../../../shared/infrastructure/geo/utm';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { ProjectFlightsStore } from '../../../application/project-flights.store';
import { ProjectLayersStore } from '../../../application/project-layers.store';
import { ProjectUploadStore } from '../../../application/project-upload.store';
import { AnchoredPanel } from '../../../infrastructure/anchored-panel';
import { GeographicPoint, MapService } from '../../../infrastructure/map.service';
import { MeasureMode, MeasurementTool } from '../../../infrastructure/measurement-tool';
import { panelHiddenByUser, rememberPanelHidden } from '../../../infrastructure/panel-preference';
import { ChatLauncher } from '../../components/chat-launcher/chat-launcher';
import { CoordinateBar, CursorReading } from '../../components/coordinate-bar/coordinate-bar';
import { MapTools } from '../../components/map-tools/map-tools';
import { ProjectTabs, Tab } from '../../components/project-tabs/project-tabs';

/** Milliseconds between readings of the cursor coordinates (~25 per second). */
const CURSOR_READING_INTERVAL = 40;

/** From this width on the side panel sits beside the map; below it, it is a drawer over it. */
const FIXED_PANEL_WIDTH = 1024;

/** What the panel takes to open or close; the map is measured again after it. */
const PANEL_TRANSITION_MS = 270;

const isWideScreen = () => window.innerWidth >= FIXED_PANEL_WIDTH;

/** Viewer of the projects. It coordinates the stores of the open project with the map and the panels. */
@Component({
  selector: 'app-map-viewer',
  imports: [
    ChatLauncher,
    ChatPanel,
    CoordinateBar,
    FlightSelector,
    Icon,
    ImagePanel,
    LayerSelector,
    MapTools,
    ProjectPanel,
    ProjectTabs,
    ProjectUpload,
    ReportPreview,
    TranslatePipe,
    VectorFeaturePanel,
  ],
  providers: [MapService, ProjectLayersStore, ProjectFlightsStore, ProjectUploadStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './map-viewer.html',
  styleUrl: './map-viewer.scss',
})
export class MapViewer implements AfterViewInit, OnDestroy {
  private readonly projectsApi = inject(ProjectsApi);
  private readonly toasts = inject(ToastStore);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly map = inject(MapService);

  protected readonly session = inject(SessionStore);
  protected readonly activeProject = inject(ActiveProjectStore);
  protected readonly layers = inject(ProjectLayersStore);
  protected readonly flights = inject(ProjectFlightsStore);
  protected readonly uploads = inject(ProjectUploadStore);

  /** `/viewer?project=7`: opens that project on entering. */
  readonly projectFromUrl = input<string | undefined>(undefined, { alias: 'project' });
  /** `/viewer?project=7&chat=1`: opens its chat too, as soon as it is ready. */
  readonly chatFromUrl = input<string | undefined>(undefined, { alias: 'chat' });
  /** The parameters apply ONCE: closing the project must not reopen it. */
  private urlApplied = false;
  private readonly chatRequested = signal(false);

  /** The project whose content THIS view has loaded. */
  private loadedProjectId: number | null = null;
  /** Answers still missing before the map can be framed over the project. */
  private readonly framePending = new Set<'summary' | 'layers'>();

  private readonly mapContainer = viewChild.required<ElementRef<HTMLDivElement>>('mapContainer');
  private readonly imagePanel = viewChild('imagePanel', { read: ElementRef<HTMLElement> });
  private readonly featurePanel = viewChild('featurePanel', { read: ElementRef<HTMLElement> });
  private readonly imageAnchor = new AnchoredPanel(() => this.map.instance);
  private readonly featureAnchor = new AnchoredPanel(() => this.map.instance);
  private measurement: MeasurementTool | null = null;
  private lastCursorReading = 0;

  protected readonly projects = signal<readonly Project[]>([]);
  protected readonly loadingProjects = signal(true);
  protected readonly summary = signal<ProjectSummary | null>(null);

  protected readonly sidePanelOpen = signal(!(isWideScreen() && panelHiddenByUser()));
  protected readonly tab = signal<Tab>('layers');
  protected readonly uploadOpen = signal(false);
  protected readonly cursorReading = signal<CursorReading | null>(null);
  protected readonly measureMode = signal<MeasureMode>(null);

  protected readonly chatOpen = signal(false);
  protected readonly chatFlight = signal<Flight | null>(null);

  protected readonly projectId = computed(() => this.activeProject.id() ?? 0);
  protected readonly editable = computed(() => this.activeProject.project()?.canEdit ?? false);
  protected readonly tabCounts = computed(() => ({
    layers: this.layers.layers().length,
    flights: this.flights.flights().length,
  }));
  protected readonly layerAllowed = computed(() => this.layers.layers().length === 0);
  /** Until the flights arrive, it is not known whether the project already has its report. */
  protected readonly reportAllowed = computed(
    () => !this.flights.loading() && canUploadReport(this.flights.flights()),
  );
  protected readonly chatAvailable = computed(
    () => this.summary()?.chat.available ?? this.flights.flights().some(chatReady),
  );
  protected readonly noChatReason = computed(
    () => this.summary()?.chat.message ?? this.translate.instant('viewer.chat-needs-report'),
  );

  constructor() {
    this.loadProjects();
    this.reloadProjectsWhenSessionChanges();
    effect(() => this.imageAnchor.sync(this.imagePanel()?.nativeElement, this.flights.selectedImage()?.coordinate));
    effect(() => this.featureAnchor.sync(this.featurePanel()?.nativeElement, this.layers.selected()?.coordinate));
    effect(() => {
      if (this.chatRequested() && this.flights.flights().some(chatReady)) {
        untracked(() => this.openChat());
      }
    });

    this.flights.indexed$.pipe(takeUntilDestroyed()).subscribe(() => this.loadSummary());
    this.uploads.uploaded$.pipe(takeUntilDestroyed()).subscribe((result) => this.onUploaded(result));
    this.map.clicks$.pipe(takeUntilDestroyed()).subscribe((point) => this.onClick(point));
    this.map.moves$.pipe(takeUntilDestroyed()).subscribe((point) => this.onPointerMove(point));
  }

  ngAfterViewInit(): void {
    this.map.create(this.mapContainer().nativeElement);
    if (this.map.instance) {
      this.measurement = new MeasurementTool(this.map.instance);
    }
  }

  ngOnDestroy(): void {
    this.measurement?.destroy();
    this.imageAnchor.release();
    this.featureAnchor.release();
  }

  // Projects

  protected openProject(project: Project): void {
    this.clearProject();
    this.activeProject.activate(project);
    // An empty project of one's own only allows one thing: uploading files to it.
    this.uploadOpen.set(project.canEdit && project.flights === 0 && !project.vectorLayers);
    this.tab.set('layers');
    this.loadedProjectId = project.id;
    this.framePending.add('summary').add('layers');
    this.flights.load(project.id);
    this.layers.load(project.id, { settled: () => this.frameAfter('layers') });
    this.loadSummary();
  }

  protected closeProject(): void {
    this.clearProject();
    this.activeProject.deactivate();
    this.loadProjects();
  }

  private clearProject(): void {
    this.framePending.clear();
    this.loadedProjectId = null;
    this.summary.set(null);
    this.chatFlight.set(null);
    this.chatOpen.set(false);
    this.flights.clear();
    this.layers.clear();
  }

  private loadProjects(): void {
    this.projectsApi.getAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (projects) => {
          this.projects.set(projects);
          this.loadingProjects.set(false);
          this.reopen(projects);
        },
        error: () => {
          this.projects.set([]);
          this.loadingProjects.set(false);
        },
      });
  }

  /** Opens the project of the URL, the active one or the one remembered from the last visit. */
  private reopen(projects: readonly Project[]): void {
    const wanted = this.takeProjectFromUrl() ?? this.activeProject.id() ?? this.activeProject.rememberedId();
    const found = projects.find((project) => project.id === wanted);
    if (found) {
      this.activeProject.refresh(found);
      if (this.loadedProjectId !== found.id) {
        this.openProject(found);
      }
    } else if (wanted !== null && this.activeProject.id() !== null) {
      this.closeProject(); // someone deleted it meanwhile
    }
  }

  private takeProjectFromUrl(): number | null {
    if (this.urlApplied || this.projectFromUrl() === undefined) {
      return null;
    }
    this.urlApplied = true;
    this.chatRequested.set(this.chatFromUrl() !== undefined);
    // Removed from the URL: reloading the page must not reopen it.
    void this.router.navigate([], {
      queryParams: { project: null, chat: null }, queryParamsHandling: 'merge', replaceUrl: true,
    });
    const id = Number(this.projectFromUrl());
    return Number.isInteger(id) && id > 0 ? id : null;
  }

  private reloadProjectsWhenSessionChanges(): void {
    let previous: string | undefined;
    effect(() => {
      const current = `${this.session.user()?.id ?? null}|${this.session.canPublish()}`;
      if (previous !== undefined && previous !== current) {
        untracked(() => this.loadProjects());
      }
      previous = current;
    });
  }

  private loadSummary(): void {
    const projectId = this.projectId();
    const finish = (summary: ProjectSummary | null) => {
      if (projectId === this.projectId()) {
        this.summary.set(summary);
        this.frameAfter('summary');
      }
    };
    this.projectsApi.getSummary(projectId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: finish, error: () => finish(null) });
  }

  /** Frames the map over the project once its summary and its layers have arrived. */
  private frameAfter(part: 'summary' | 'layers'): void {
    if (!this.framePending.delete(part) || this.framePending.size > 0) {
      return;
    }
    const extent = unionExtent([this.summary()?.extent, ...this.layers.layers().map((layer) => layer.extent)]);
    if (extent) {
      this.map.fitArea(extent);
    }
  }

  // Uploads

  protected onUpload({ report, layer }: UploadFiles): void {
    if (report) {
      this.uploads.previewReport(this.projectId(), report);
    }
    if (layer) {
      this.uploads.uploadLayer(this.projectId(), layer);
    }
  }

  private onUploaded({ layer }: UploadResult): void {
    this.tab.set(layer ? 'layers' : 'flights');
    if (layer) {
      this.layers.load(this.projectId(), { show: layer.slug });
    }
    this.flights.load(this.projectId());
    this.loadSummary();
    this.loadProjects();
  }

  // Map

  private onClick(point: GeographicPoint): void {
    // During a measurement, the click belongs to the drawing tool.
    if (this.measureMode() !== null) {
      return;
    }
    // One panel at a time, and the photo has priority over what lies under it.
    if (this.flights.selectImageAt(point)) {
      this.layers.closeFeature();
    } else if (this.layers.selectAt(point)) {
      this.flights.closeImage();
    } else {
      this.layers.closeFeature();
    }
  }

  private onPointerMove({ lon, lat }: GeographicPoint): void {
    const now = Date.now();
    if (now - this.lastCursorReading >= CURSOR_READING_INTERVAL) {
      this.lastCursorReading = now;
      this.cursorReading.set({ lon, lat, utm: toUtm(lon, lat) });
    }
  }

  protected toggleMeasurement(mode: Exclude<MeasureMode, null>): void {
    const next = this.measureMode() === mode ? null : mode;
    this.measureMode.set(next);
    this.measurement?.activate(next);
  }

  protected clearMeasurement(): void {
    this.measureMode.set(null);
    this.measurement?.clear();
  }

  // Flights and chat

  protected onFlightSelected(flight: Flight | null): void {
    this.flights.show(flight);
    if (chatReady(flight)) {
      this.chatFlight.set(flight);
    }
  }

  protected tryOpenChat(): void {
    if (this.chatAvailable()) {
      this.openChat();
    } else {
      this.toasts.info(this.noChatReason());
    }
  }

  /** The flight on the map or the only one with a chat is chosen for the user. */
  private openChat(): void {
    this.chatRequested.set(false);
    if (!this.chatFlight()) {
      const active = this.flights.active();
      const ready = this.flights.flights().filter(chatReady);
      this.chatFlight.set(chatReady(active) ? active : ready.length === 1 ? ready[0] : null);
    }
    this.chatOpen.set(true);
  }

  protected onChatFlightChosen(flight: Flight | null): void {
    this.chatFlight.set(flight);
    if (flight && flight.flightId !== this.flights.active()?.flightId) {
      this.onFlightSelected(flight);
    }
  }

  // Side panel

  /** Esc and the backdrop close the panel only while it is a drawer. */
  protected closeDrawer(): void {
    if (!isWideScreen()) {
      this.sidePanelOpen.set(false);
    }
  }

  protected toggleSidePanel(): void {
    this.sidePanelOpen.update((open) => !open);
    if (isWideScreen()) {
      rememberPanelHidden(!this.sidePanelOpen());
    }
    setTimeout(() => this.map.updateSize(), PANEL_TRANSITION_MS);
  }
}
