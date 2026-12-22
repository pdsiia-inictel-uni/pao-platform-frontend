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
import { TranslatePipe } from '@ngx-translate/core';
import { of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Flight } from '../../../../reports/domain/model/flight.entity';
import { ReportsApi } from '../../../../reports/infrastructure/reports-api';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import {
  SpeciesCount,
  speciesOf,
  summarizeSpecies,
} from '../../../domain/model/palm-inventory';
import { VectorLayer } from '../../../domain/model/project.entity';
import { ProjectsApi } from '../../../infrastructure/projects-api';
import { PdfReader } from '../pdf-reader/pdf-reader';

type Attributes = Readonly<Record<string, string>>;

/** The part of a GeoJSON point the preview reads. */
interface PreviewFeature {
  readonly geometry: { readonly type: string; readonly coordinates: unknown } | null;
  readonly properties: { readonly attributes?: Attributes | null } | null;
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
  imports: [Icon, PdfReader, TranslatePipe],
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
          </div>
        </article>
      } @empty {
        <p class="empty">{{ 'files.kml-none' | translate }}</p>
      }
    } @else {
      @for (f of reports(); track f.flightId) {
        <article class="report">
          <header class="report__head">
            <p class="name">{{ 'files.flight' | translate: { code: f.flightCode } }}</p>
            @if (f.reportStatus === 'READY' && f.pageCount) {
              <p class="meta">{{ 'files.pages' | translate: { count: f.pageCount } }}</p>
            }
          </header>
          @if (f.reportStatus === 'READY') {
            <app-pdf-reader [pageUrl]="pageUrlOf(f)" [total]="total(f)" />
          } @else {
            <p class="empty">{{ (f.reportStatus === 'FAILED' ? 'files.pdf-failed' : 'files.pdf-processing') | translate }}</p>
          }
        </article>
      } @empty {
        <p class="empty">{{ 'files.pdf-none' | translate }}</p>
      }
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
    .empty { margin: 0; font-size: var(--texto-sm); color: var(--muted); }
    .name { margin: 0; font-size: var(--texto-sm); font-weight: var(--peso-seminegrita); color: var(--ink);
            overflow-wrap: anywhere; }
    .meta { margin: 2px 0 0; font-size: var(--texto-xs); color: var(--muted); }
    .placeholder { font-size: 28px; color: var(--subtle); }

    /* ── KML ── */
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

    /* ── PDF: the page as wide as the reading column allows ── */
    .report { display: flex; flex-direction: column; gap: 12px; }
    .report__head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; }
    .report__head .meta { margin: 0; }


    @media (max-width: 760px) {
      .layer { grid-template-columns: minmax(0, 1fr); }
    }
  `,
})
export class ProjectFiles {
  private readonly projects = inject(ProjectsApi);
  private readonly reportsApi = inject(ReportsApi);
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);

  readonly projectId = input.required<number>();
  readonly show = input.required<'kml' | 'pdf'>();
  /** «See on the map»: the page decides how the viewer opens. */
  readonly openMap = output<void>();

  protected readonly loading = signal(true);
  protected readonly layers = signal<readonly VectorLayer[]>([]);
  private readonly flights = signal<readonly Flight[]>([]);
  protected readonly previews = signal<Readonly<Record<string, LayerPreview | null>>>({});
  /** Flights with a PDF: ready to read, or still being read by the server. */
  protected readonly reports = computed(() => this.flights().filter((f) => f.reportStatus !== null));

  constructor() {
    effect(() => {
      const id = this.projectId();
      const show = this.show();
      untracked(() => this.load(id, show));
    });
  }

  /** One function per report, kept: the reader would otherwise get a new one on every check. */
  private readonly pageUrls = new Map<number, (page: number) => string>();

  protected pageUrlOf(f: Flight): (page: number) => string {
    let url = this.pageUrls.get(f.flightId);
    if (!url) {
      const project = this.projectId();
      url = (page: number) => this.reportsApi.reportPageUrl(project, f.flightId, page);
      this.pageUrls.set(f.flightId, url);
    }
    return url;
  }

  protected total(f: Flight): number {
    return Math.max(1, f.pageCount ?? 1);
  }

  private load(id: number, show: 'kml' | 'pdf'): void {
    this.loading.set(true);
    this.previews.set({});
    this.pageUrls.clear();
    if (show === 'pdf') {
      this.reportsApi.getFlights(id).pipe(catchError(() => of([] as Flight[])), takeUntilDestroyed(this.destroyRef))
        .subscribe((flights) => {
          this.flights.set(flights);
          this.loading.set(false);
        });
      return;
    }
    this.projects.getVectorLayers(id).pipe(catchError(() => of([] as VectorLayer[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((layers) => {
        this.layers.set(layers);
        this.loading.set(false);
        for (const l of layers) {
          this.http
            .get<{ features?: PreviewFeature[] }>(this.projects.vectorFeaturesUrl(id, l.slug))
            .pipe(catchError(() => of({ features: [] })), takeUntilDestroyed(this.destroyRef))
            .subscribe((fc) => {
              this.previews.update((all) => ({ ...all, [l.slug]: layerPreview(fc.features ?? []) }));
            });
        }
      });
  }
}
