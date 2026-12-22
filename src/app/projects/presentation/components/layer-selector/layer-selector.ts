import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { ProductType } from '../../../../catalog/domain/model/raster-layer.entity';
import { INDEX_RAMP } from '../../../../map-viewer/infrastructure/wms-styles';
import { formatDate, formatNumber } from '../../../../shared/infrastructure/i18n/formatting';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { LoadingIndicator } from '../../../../shared/presentation/components/loading-indicator/loading-indicator';
import { SpeciesCount } from '../../../domain/model/palm-inventory';
import { ProjectLayer, VectorLayer } from '../../../domain/model/project.entity';
import { vectorColor } from '../../../infrastructure/vector-layer.factory';
import { PalmInventoryPanel } from '../palm-inventory-panel/palm-inventory-panel';

/** Icon of each layer type. The same one the upload form uses. */
export const PRODUCT_ICONS: Record<ProductType, string> = {
  ORTHOMOSAIC: 'terrain',
  VEGETATION_INDEX: 'eco',
  HEATMAP: 'whatshot',
  SATELLITE_IMAGE: 'satellite',
};

/** Layers of the open project, as the server lists them. */
@Component({
  selector: 'app-layer-selector',
  imports: [Icon, LoadingIndicator, TranslatePipe, PalmInventoryPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel-section" [attr.aria-label]="'layers.title' | translate">
      @if (loading()) {
        <app-loading-indicator message="layers.loading" />
      } @else if (layers().length === 0 && vectorLayers().length === 0) {
        <p class="panel-text">{{ 'layers.none' | translate }}</p>
      } @else {
        @if (layers().length) {
          <ul class="panel-list">
            @for (l of layers(); track l.slug) {
              <li>
                <button
                  type="button"
                  class="panel-row"
                  [class.panel-row--active]="l.slug === activeSlug()"
                  [attr.aria-pressed]="l.slug === activeSlug()"
                  [title]="(l.slug === activeSlug() ? 'layers.hide' : 'layers.show') | translate"
                  (click)="toggle(l)"
                >
                  <app-icon class="panel-row__icon" [name]="icon(l)" />
                  <span class="panel-row__text">
                    <span class="panel-row__title">{{ l.title }}</span>
                    <span class="panel-row__meta">
                      <span class="type">{{ l.productLabel }}</span>
                      @if (l.flightCode) {
                        <span class="panel-code">{{ l.flightCode }}</span>
                      }
                      @if (l.capturedOn) {
                        <span>{{ date(l.capturedOn) }}</span>
                      }
                      @if (l.gsdCm) {
                        <span>{{ resolution(l.gsdCm) }}</span>
                      }
                    </span>
                  </span>
                  <app-icon class="panel-row__eye"
                            [name]="l.slug === activeSlug() ? 'visibility' : 'visibility_off'" />
                </button>
              </li>
            }
          </ul>

          <!-- Opacity of the visible layer: to compare it with the satellite or the palms. -->
          @if (activeSlug() && hasActiveRaster()) {
            <div class="opacity">
              <label class="opacity__label" for="raster-opacity">
                {{ 'layers.opacity' | translate }}
                <strong>{{ percent(opacity()) }}</strong>
              </label>
              <input id="raster-opacity" class="opacity__range" type="range" min="0" max="100" step="5"
                     [value]="round(opacity() * 100)"
                     [attr.aria-valuetext]="percent(opacity())"
                     (input)="onOpacity($event)" />
            </div>
          }

          @if (activeIndex()) {
            <div class="legend">
              <p class="legend__title">{{ 'layers.index-legend' | translate }}</p>
              <div class="ramp" role="img" [attr.aria-label]="'layers.index-scale' | translate"
                   [style.background-image]="gradient()"></div>
              <div class="ramp__marks" aria-hidden="true">
                <span>−1</span><span>0</span><span>{{ half() }}</span><span>1</span>
              </div>
              <p class="legend__note">{{ 'layers.index-note' | translate }}</p>
            </div>
          }
        }

        @if (vectorLayers().length) {
          <div class="vectors">
            @if (layers().length) {
              <h3 class="vectors__title">{{ 'layers.vector-title' | translate }}</h3>
            }
            <ul class="panel-list">
              @for (v of vectorLayers(); track v.slug) {
                <li>
                  <button
                    type="button"
                    class="panel-row"
                    [class.panel-row--active]="visibleVectors().has(v.slug)"
                    [attr.aria-pressed]="visibleVectors().has(v.slug)"
                    [title]="(visibleVectors().has(v.slug) ? 'layers.hide' : 'layers.show') | translate"
                    (click)="toggleVector.emit(v)"
                  >
                    @if (species(v.slug); as list) {
                      <!-- An inventory has no single colour: one per species. -->
                      <span class="swatch swatch--species" [style.background]="speciesSwatch(list)"></span>
                    } @else {
                      <span class="swatch" [style.border-color]="color(v.slug)"
                            [style.background]="visibleVectors().has(v.slug) ? color(v.slug) : 'transparent'"></span>
                    }
                    <span class="panel-row__text">
                      <span class="panel-row__title">{{ v.title }}</span>
                      <span class="panel-row__meta">
                        @if (species(v.slug)) {
                          <span>{{ 'layers.palms-count' | translate: { count: v.pointCount } }}</span>
                        } @else {
                          <span class="type">KML</span>
                          @if (v.polygonCount) {
                            <span>{{ 'layers.vector-polygons' | translate: { count: v.polygonCount } }}</span>
                          }
                          @if (v.lineCount) {
                            <span>{{ 'layers.vector-lines' | translate: { count: v.lineCount } }}</span>
                          }
                          @if (v.pointCount) {
                            <span>{{ 'layers.vector-points' | translate: { count: v.pointCount } }}</span>
                          }
                        }
                      </span>
                    </span>
                    <app-icon class="panel-row__eye"
                              [name]="visibleVectors().has(v.slug) ? 'visibility' : 'visibility_off'" />
                  </button>

                  <!-- A palm inventory: its legend by species, in its own panel. -->
                  @if (species(v.slug); as list) {
                    <app-palm-inventory-panel
                      [title]="v.title"
                      [species]="list"
                      [hidden]="hiddenSpecies().get(v.slug) ?? noneHidden"
                      (toggleSpecies)="toggleSpecies.emit({ slug: v.slug, species: $event })"
                      (reset)="resetPalms.emit(v.slug)"
                    />
                  }
                </li>
              }
            </ul>
          </div>
        }
      }
    </section>
  `,
  styles: `
    .panel-row__eye { font-size: var(--texto-lg); color: var(--subtle); }
    .panel-row--active .panel-row__eye { color: var(--pri); }

    .type {
      padding: 1px 6px;
      font-size: var(--texto-xs);
      font-weight: var(--peso-seminegrita);
      color: var(--ink-secondary);
      background: var(--bg-alt);
      border-radius: var(--radius-full);
    }

    /* The «·» separator of the panel must not appear after the type label. */
    .panel-row__meta > .type + span::before { content: none; margin-right: 0; }

    .panel-list + .vectors, .legend + .vectors { margin-top: 14px; }
    /* A divider only when the raster list (or its legend) is above. */
    .panel-list + .vectors,
    .legend + .vectors { padding-top: 14px; border-top: 1px dashed var(--border); }

    .vectors__title {
      margin: 0 0 6px;
      font-size: var(--texto-xs);
      font-weight: var(--peso-seminegrita);
      color: var(--ink-secondary);
    }

    /* The colour of the layer on the map: filled while it is visible. */
    .swatch {
      flex-shrink: 0;
      width: 14px;
      height: 14px;
      border: 2.5px solid;
      border-radius: 4px;
      box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.35);
    }

    /* Three species in one square: the layer has one colour per species. */
    .swatch--species { border: 0; }

    .opacity { margin-top: 12px; padding: 10px 12px; background: var(--bg-alt);
               border-radius: var(--radius-sm); }
    .opacity__label { display: flex; justify-content: space-between; align-items: baseline;
                      font-size: var(--texto-xs); color: var(--ink-secondary); }
    .opacity__label strong { font-variant-numeric: tabular-nums; color: var(--ink); }
    .opacity__range { width: 100%; margin: 6px 0 0; accent-color: var(--pri); cursor: pointer; }

    .legend {
      margin-top: 14px;
      padding-top: 14px;
      border-top: 1px dashed var(--border);
    }

    .legend__title {
      margin: 0 0 8px;
      font-size: var(--texto-xs);
      font-weight: var(--peso-seminegrita);
      color: var(--ink-secondary);
    }

    .ramp {
      height: 10px;
      border-radius: 3px;
    }

    .ramp__marks {
      display: flex;
      justify-content: space-between;
      margin-top: 4px;
      font-size: var(--texto-xs);
      font-variant-numeric: tabular-nums;
      color: var(--muted);
    }

    .legend__note {
      margin: 8px 0 0;
      font-size: var(--texto-xs);
      line-height: 1.45;
      color: var(--muted);
    }
  `,
})
export class LayerSelector {
  private readonly translate = inject(TranslateService);

  readonly layers = input.required<readonly ProjectLayer[]>();
  readonly loading = input(false);
  readonly activeSlug = input<string | null>(null);

  /** Vector layers (KML) of the project, and which ones are on the map. */
  readonly vectorLayers = input<readonly VectorLayer[]>([]);
  readonly visibleVectors = input<ReadonlySet<string>>(new Set());

  /** Palms per species of the visible inventories, and the species turned off. */
  readonly vectorSpecies = input<ReadonlyMap<string, readonly SpeciesCount[]>>(new Map());
  readonly hiddenSpecies = input<ReadonlyMap<string, ReadonlySet<string>>>(new Map());

  /** Opacity of the visible raster, 0–1. */
  readonly opacity = input(1);
  readonly opacityChange = output<number>();

  /** `null` means «turn the layer off». */
  readonly select = output<ProjectLayer | null>();
  /** Shows or hides a vector layer; the others stay as they are. */
  readonly toggleVector = output<VectorLayer>();
  /** Turns a species of an inventory on or off. */
  readonly toggleSpecies = output<{ slug: string; species: string }>();
  /** Every species of an inventory on again. */
  readonly resetPalms = output<string>();

  protected readonly noneHidden: ReadonlySet<string> = new Set();

  /** The visible layer is painted with the index ramp: it must be explained. */
  protected readonly activeIndex = computed(() =>
    this.layers().some((l) => l.slug === this.activeSlug() && l.representation === 'INDEX_RAMP'),
  );

  /** The gradient is built with the SAME steps as the style of the map. */
  protected readonly gradient = computed(() => {
    const steps = INDEX_RAMP.map((s) => `${s.color} ${Math.round(((s.value + 1) / 2) * 100)}%`);
    return `linear-gradient(to right, ${steps.join(', ')})`;
  });

  protected readonly hasActiveRaster = computed(() =>
    this.layers().some((l) => l.slug === this.activeSlug()),
  );

  protected onOpacity(event: Event): void {
    this.opacityChange.emit(Number((event.target as HTMLInputElement).value) / 100);
  }

  protected percent(value: number): string {
    return `${Math.round(value * 100)} %`;
  }

  protected round(value: number): number {
    return Math.round(value);
  }

  protected resolution(gsdCm: number): string {
    const lang = this.translate.getCurrentLang();
    return gsdCm >= 100
      ? `${formatNumber(Math.round(gsdCm) / 100, lang, 2)} m/px`
      : `${formatNumber(Math.round(gsdCm * 10) / 10, lang, gsdCm < 10 ? 1 : 0)} cm/px`;
  }

  protected half(): string {
    return this.translate.getCurrentLang() === 'es' ? '0,5' : '0.5';
  }

  protected date(iso: string): string {
    return formatDate(iso, this.translate.getCurrentLang());
  }

  protected color(slug: string): string {
    return vectorColor(slug);
  }

  /** Species of a VISIBLE inventory; `null` for any other vector layer. */
  protected species(slug: string): readonly SpeciesCount[] | null {
    return this.visibleVectors().has(slug) ? (this.vectorSpecies().get(slug) ?? null) : null;
  }






  /** The species colours side by side, in the square of the layer. */
  protected speciesSwatch(list: readonly SpeciesCount[]): string {
    const step = 100 / list.length;
    const stops = list.map((s, i) => `${s.color} ${i * step}% ${(i + 1) * step}%`);
    return `linear-gradient(135deg, ${stops.join(', ')})`;
  }

  protected icon(l: ProjectLayer): string {
    return PRODUCT_ICONS[l.productType] ?? 'layers';
  }

  protected toggle(l: ProjectLayer): void {
    this.select.emit(l.slug === this.activeSlug() ? null : l);
  }
}
