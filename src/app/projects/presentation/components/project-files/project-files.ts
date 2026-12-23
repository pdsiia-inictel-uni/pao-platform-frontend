import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Observable, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import {
  Flight,
  INDEX_POLL_MS,
  MAX_INDEX_POLLS,
  canUploadReport,
  chatReady,
  isIndexing,
} from '../../../../reports/domain/model/flight.entity';
import { ReportsApi } from '../../../../reports/infrastructure/reports-api';
import { IndexProgress } from '../../../../reports/presentation/components/index-progress/index-progress';
import { UPLOAD_LIMIT_MB, fileProblem } from '../../../domain/model/upload-file';
import { errorsInForm } from '../../../../shared/infrastructure/http-errors';
import { ToastStore } from '../../../../shared/application/toast.store';
import { formatDate } from '../../../../shared/infrastructure/i18n/formatting';
import { ConfirmationDialog } from '../../../../shared/presentation/components/confirmation-dialog/confirmation-dialog';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import {
  SpeciesCount,
  speciesOf,
  summarizeSpecies,
} from '../../../domain/model/palm-inventory';
import { VectorLayer } from '../../../domain/model/project.entity';
import { ProjectsApi } from '../../../infrastructure/projects-api';
import { ReportUpload } from '../report-upload/report-upload';

type Attributes = Readonly<Record<string, string>>;

/** The part of a GeoJSON point the preview reads. */
interface PreviewFeature {
  readonly geometry: { readonly type: string; readonly coordinates: unknown } | null;
  readonly properties: { readonly attributes?: Attributes | null } | null;
}

/** The file waiting for its deletion to be confirmed. */
interface Doomed {
  readonly kind: 'kml' | 'report';
  readonly name: string;
  readonly request: () => Observable<void>;
}

/** A dot of the preview, already in the coordinates of its SVG. */
export interface PreviewDot {
  readonly x: number;
  readonly y: number;
  readonly color: string;
}

/** What a KML layer looks like from above: its dots and its species. */
export interface LayerPreview {
  readonly width: number;
  readonly height: number;
  readonly dots: readonly PreviewDot[];
  readonly species: readonly SpeciesCount[] | null;
}

const PREVIEW_WIDTH = 640;
const PREVIEW_PAD = 10;
/** More dots than this say nothing more at this size; they only slow the page. */
const MAX_DOTS = 4000;
const NEUTRAL_DOT = '#0f6f7a';

export function layerPreview(features: readonly PreviewFeature[]): LayerPreview | null {
  const points: { lon: number; lat: number; props: Attributes | null }[] = [];
  for (const f of features) {
    const c = f.geometry?.type === 'Point' ? f.geometry.coordinates : null;
    if (Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
      points.push({ lon: c[0] as number, lat: c[1] as number, props: f.properties?.attributes ?? null });
    }
  }
  if (points.length === 0) {
    return null;
  }
  const lons = points.map((p) => p.lon);
  const lats = points.map((p) => p.lat);
  const [minLon, maxLon] = [Math.min(...lons), Math.max(...lons)];
  const [minLat, maxLat] = [Math.min(...lats), Math.max(...lats)];
  const shrink = Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180));
  const spanX = Math.max((maxLon - minLon) * shrink, 1e-9);
  const spanY = Math.max(maxLat - minLat, 1e-9);
  const inner = PREVIEW_WIDTH - 2 * PREVIEW_PAD;
  // Wide plots keep the full width; tall ones are capped so the card stays short.
  const scale = Math.min(inner / spanX, (inner * 0.6) / spanY);
  const width = PREVIEW_WIDTH;
  const height = Math.round(spanY * scale + 2 * PREVIEW_PAD);
  const offsetX = (width - spanX * scale) / 2;
  const step = Math.max(1, Math.ceil(points.length / MAX_DOTS));
  const dots: PreviewDot[] = [];
  for (let i = 0; i < points.length; i += step) {
    const p = points[i];
    const species = speciesOf(p.props);
    dots.push({
      x: +(offsetX + (p.lon - minLon) * shrink * scale).toFixed(1),
      y: +(PREVIEW_PAD + (maxLat - p.lat) * scale).toFixed(1),
      color: species ? species.color : NEUTRAL_DOT,
    });
  }
  return { width, height, dots, species: summarizeSpecies(points.map((p) => p.props)) };
}

@Component({
  selector: 'app-project-files',
  imports: [ConfirmationDialog, Icon, IndexProgress, ReportUpload, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <p class="empty">{{ 'common.loading' | translate }}</p>
    } @else if (show() === 'kml') {
      @for (l of layers(); track l.slug) {
        <article class="layer">
          <div class="layer__drawing">
            @if (previews()[l.slug]; as pv) {
              <svg [attr.viewBox]="'0 0 ' + pv.width + ' ' + pv.height" role="img"
                   [attr.aria-label]="'files.kml-preview' | translate: { name: l.title }">
                @for (d of pv.dots; track $index) {
                  <circle [attr.cx]="d.x" [attr.cy]="d.y" r="3.4" [attr.fill]="d.color" />
                }
              </svg>
            } @else {
              <app-icon name="layers" class="placeholder" />
            }
          </div>
          <div class="layer__about">
            <p class="name">{{ l.title }}</p>
            <p class="meta">{{ 'files.features' | translate: { count: l.featureCount } }}</p>
            @if (previews()[l.slug]?.species; as species) {
              <ul class="species">
                @for (s of species; track s.key) {
                  <li>
                    <svg class="species__dot" viewBox="0 0 10 10" aria-hidden="true">
                      <circle cx="5" cy="5" r="5" [attr.fill]="s.color" />
                    </svg>
                    <span>{{ s.label }}</span><b>{{ s.count }}</b>
                  </li>
                }
              </ul>
            }
            <button type="button" class="btn btn--tint" (click)="openMap.emit()">
              <app-icon name="map" /> {{ 'files.see-map' | translate }}
            </button>
            <button type="button" class="btn btn--soft delete-link" (click)="askDeleteLayer(l)">
              <app-icon name="delete" /> {{ 'files.kml-delete' | translate }}
            </button>
          </div>
        </article>
      } @empty {
        <p class="empty">{{ 'files.kml-none' | translate }}</p>
        @if (layersKnown()) {
          <label class="btn btn--primary upload" [class.upload--busy]="uploading()">
            <input class="visually-hidden" type="file" accept=".kml" [disabled]="uploading()"
                   (change)="onKmlPicked($event)" />
            <app-icon [name]="uploading() ? 'hourglass_empty' : 'upload_file'" />
            {{ (uploading() ? 'upload.uploading' : 'files.kml-upload') | translate }}
          </label>
        }
        @if (kmlError(); as message) {
          <p class="error" role="alert">{{ message }}</p>
        }
      }
    } @else {
      @for (f of reports(); track f.flightId) {
        <article class="report">
          <header class="report__head">
            <div>
              <p class="report__flight">{{ 'files.flight' | translate: { code: f.flightCode } }}</p>
              @if (f.capturedOn) {
                <p class="meta">{{ 'files.captured-on' | translate: { date: date(f.capturedOn) } }}</p>
              }
            </div>
            <button type="button" class="btn-icon btn-icon--danger report__delete"
                    [title]="'files.report-delete' | translate" (click)="askDeleteReport(f)">
              <app-icon name="delete" [label]="'files.report-delete' | translate" />
            </button>
          </header>
          <p class="report__count">
            @if (f.palms !== null) {
              <strong>{{ f.palms }}</strong> {{ 'files.palms' | translate }}
            }
            <span>{{ 'files.in-photos' | translate: { count: f.photos } }}</span>
          </p>
          <footer class="report__chat" [class.report__chat--failed]="!indexing(f) && !chatReady(f)">
            @if (indexing(f)) {
              <app-index-progress [percent]="f.indexProgress" />
            } @else if (chatReady(f)) {
              <img src="assets/img/chat-assistant.png" alt="" width="216" height="256" />
              <p role="status">{{ 'files.report-ready' | translate }}</p>
              <button type="button" class="btn btn--primary" (click)="openChat.emit()">
                <app-icon name="forum" /> {{ 'files.report-ask' | translate }}
              </button>
            } @else {
              <app-icon name="warning_amber" />
              <p role="status">{{ 'files.report-failed' | translate }}</p>
            }
          </footer>
        </article>
      } @empty {
        <p class="empty">{{ 'files.report-none' | translate }}</p>
      }
      @if (uploadAllowed()) {
        <app-report-upload [projectId]="projectId()" [again]="reports().length > 0" (registered)="onChanged()" />
      }
    }

    <app-confirmation-dialog
      [open]="doomed() !== null"
      [title]="(doomed()?.kind === 'report' ? 'files.report-delete' : 'files.kml-delete') | translate"
      [message]="(doomed()?.kind === 'report' ? 'files.report-delete-message' : 'files.kml-delete-message')
                 | translate: { name: doomed()?.name }"
      [confirmText]="'projects.delete' | translate"
      [dangerous]="true"
      [busy]="deleting()"
      (confirm)="confirmDelete()"
      (cancel)="doomed.set(null)"
    />
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
    .empty { margin: 0; font-size: var(--texto-sm); color: var(--muted); }
    .name { margin: 0; font-size: var(--texto-sm); font-weight: var(--peso-seminegrita); color: var(--ink);
            overflow-wrap: anywhere; }
    .meta { margin: 2px 0 0; font-size: var(--texto-xs); color: var(--muted); }
    .placeholder { font-size: 28px; color: var(--subtle); }

    .layer { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 24px; align-items: start; }
    .layer__drawing { display: grid; place-items: center; min-height: 10rem; padding: 8px;
                      background: var(--gris-50); border: 1px solid var(--gris-100); border-radius: var(--radio-md); }
    .layer__drawing svg { display: block; width: 100%; height: auto; }
    .layer__about { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
    .species { display: flex; flex-direction: column; gap: 8px; width: 100%; margin: 0; padding: 0; list-style: none;
               font-size: var(--texto-sm); color: var(--ink-secondary); }
    .species li { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 8px;
                  padding-bottom: 8px; border-bottom: 1px solid var(--gris-100); }
    .species b { font-weight: var(--peso-seminegrita); color: var(--ink); font-variant-numeric: tabular-nums; }
    .species__dot { display: block; width: 10px; height: 10px; }

    .report { border: 1px solid var(--border); border-radius: var(--radio); overflow: hidden; }
    .report__head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
                    padding: 16px 12px 0 20px; }
    .report__flight { margin: 0; font-size: var(--texto-base); font-weight: var(--peso-seminegrita); color: var(--ink);
                      overflow-wrap: anywhere; }
    .report__count { margin: 0; padding: 12px 20px 20px; font-size: var(--texto-lg); color: var(--ink-secondary); }
    .report__count strong { margin-right: 4px; font-size: var(--texto-cifra); font-weight: var(--peso-negrita);
                            line-height: var(--interlineado-ajustado); letter-spacing: var(--espaciado-cifra);
                            color: var(--marca-800); }
    .report__count span { color: var(--muted); }
    .report__chat { display: flex; align-items: center; gap: 12px; padding: 12px 20px;
                    background: var(--marca-50); border-top: 1px solid var(--marca-100); }
    .report__chat img { flex-shrink: 0; width: auto; height: 48px; }
    .report__chat p { flex: 1 1 auto; margin: 0; font-size: var(--texto-sm); color: var(--ink-secondary); }
    .report__chat .btn { flex-shrink: 0; }
    .report__chat app-index-progress { flex: 1 1 auto; }
    .report__chat--failed { background: var(--ambar-suave); border-top-color: transparent; }
    .report__chat--failed app-icon { font-size: 20px; color: var(--ambar); }

    .upload { align-self: flex-start; }
    .upload:focus-within { outline: 2px solid var(--pri); outline-offset: 2px; }
    .upload--busy { opacity: 0.6; cursor: progress; }
    .error { margin: 0; font-size: var(--texto-sm); color: var(--danger); }

    @media (max-width: 760px) {
      .layer { grid-template-columns: minmax(0, 1fr); }
    }
    @media (max-width: 480px) {
      .report__chat { flex-wrap: wrap; }
      .report__chat p { flex-basis: 60%; }
      .report__chat .btn { width: 100%; }
    }
  `,
})
export class ProjectFiles {
  private readonly projects = inject(ProjectsApi);
  private readonly reportsApi = inject(ReportsApi);
  private readonly http = inject(HttpClient);
  private readonly toasts = inject(ToastStore);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly projectId = input.required<number>();
  readonly show = input.required<'kml' | 'report'>();
  /** «See on the map»: the page decides how the viewer opens. */
  readonly openMap = output<void>();
  /** «Ask»: the viewer opens with the chat of the report. */
  readonly openChat = output<void>();
  /** A file was added or deleted: the counts of the project changed. */
  readonly changed = output<void>();

  protected readonly loading = signal(true);
  protected readonly layers = signal<readonly VectorLayer[]>([]);
  private readonly flights = signal<readonly Flight[]>([]);
  /** A failed request is not «no report»: nothing is offered then. */
  protected readonly flightsKnown = signal(false);
  protected readonly layersKnown = signal(false);
  protected readonly uploading = signal(false);
  protected readonly kmlError = signal<string | null>(null);
  protected readonly doomed = signal<Doomed | null>(null);
  protected readonly deleting = signal(false);
  private pollTimer: ReturnType<typeof setTimeout> | undefined;
  protected readonly previews = signal<Readonly<Record<string, LayerPreview | null>>>({});
  protected readonly reports = computed(() => this.flights().filter((f) => f.reportId !== null));

  protected readonly uploadAllowed = computed(() => this.flightsKnown() && canUploadReport(this.flights()));

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.pollTimer));
    effect(() => {
      const id = this.projectId();
      const show = this.show();
      untracked(() => this.load(id, show));
    });
  }

  protected date(iso: string): string {
    return formatDate(iso, this.translate.getCurrentLang());
  }

  protected readonly chatReady = chatReady;
  protected readonly indexing = isIndexing;

  protected onChanged(): void {
    clearTimeout(this.pollTimer);
    if (this.show() === 'report') {
      this.loadFlights(this.projectId());
    } else {
      this.loadLayers(this.projectId());
    }
    this.changed.emit();
  }

  protected askDeleteLayer(l: VectorLayer): void {
    const project = this.projectId();
    this.doomed.set({ kind: 'kml', name: l.title, request: () => this.projects.deleteVectorLayer(project, l.slug) });
  }

  protected askDeleteReport(f: Flight): void {
    const project = this.projectId();
    this.doomed.set({ kind: 'report', name: f.flightCode, request: () => this.reportsApi.deleteReport(project, f.flightId) });
  }

  protected confirmDelete(): void {
    const doomed = this.doomed();
    if (!doomed || this.deleting()) {
      return;
    }
    this.deleting.set(true);
    doomed.request().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.toasts.success(this.translate.instant(doomed.kind === 'report' ? 'files.report-deleted' : 'files.kml-deleted'));
        this.closeDeletion();
      },
      // The interceptor says why; reloading shows what is really left.
      error: () => this.closeDeletion(),
    });
  }

  private closeDeletion(): void {
    this.deleting.set(false);
    this.doomed.set(null);
    this.onChanged();
  }

  protected onKmlPicked(event: Event): void {
    const field = event.target as HTMLInputElement;
    const file = field.files?.[0];
    field.value = ''; // choosing the same file again must fire the change
    if (!file) {
      return;
    }
    const problem = fileProblem('layer', file);
    if (problem) {
      this.kmlError.set(problem === 'wrong-type'
        ? this.translate.instant('files.kml-wrong')
        : this.translate.instant('upload.too-large', { name: file.name, max: UPLOAD_LIMIT_MB.layer }));
      return;
    }
    this.kmlError.set(null);
    this.uploading.set(true);
    this.projects.upload(this.projectId(), null, file, errorsInForm())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.uploading.set(false);
          result.notes.forEach((n) => this.toasts.info(n));
          this.onChanged();
        },
        error: (error: unknown) => {
          this.uploading.set(false);
          this.kmlError.set(this.toasts.errorMessage(error, this.translate.instant('viewer.upload-failed')));
        },
      });
  }

  /** Asks again while a report is being indexed, so its chat appears without reopening the page. */
  private loadFlights(id: number, polls = 0): void {
    this.reportsApi.getFlights(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (flights) => {
        if (id !== this.projectId()) {
          return;
        }
        this.flights.set(flights);
        this.flightsKnown.set(true);
        this.loading.set(false);
        if (flights.some(isIndexing) && polls < MAX_INDEX_POLLS) {
          this.pollTimer = setTimeout(() => this.loadFlights(id, polls + 1), INDEX_POLL_MS);
        }
      },
      error: () => this.loading.set(false),
    });
  }

  private load(id: number, show: 'kml' | 'report'): void {
    this.loading.set(true);
    this.previews.set({});
    clearTimeout(this.pollTimer);
    if (show === 'report') {
      this.flightsKnown.set(false);
      this.loadFlights(id);
      return;
    }
    this.layersKnown.set(false);
    this.loadLayers(id);
  }

  private loadLayers(id: number): void {
    this.projects.getVectorLayers(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (layers) => {
        this.layers.set(layers);
        this.layersKnown.set(true);
        this.loading.set(false);
        for (const l of layers) {
          this.http
            .get<{ features?: PreviewFeature[] }>(this.projects.vectorFeaturesUrl(id, l.slug))
            .pipe(catchError(() => of({ features: [] })), takeUntilDestroyed(this.destroyRef))
            .subscribe((fc) => {
              this.previews.update((all) => ({ ...all, [l.slug]: layerPreview(fc.features ?? []) }));
            });
        }
      },
      error: () => this.loading.set(false),
    });
  }
}
