import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { ProductType } from '../../../../catalog/domain/model/raster-layer.entity';
import { INDEX_RAMP } from '../../../../map-viewer/infrastructure/wms-styles';
import { formatDate } from '../../../../shared/infrastructure/i18n/formatting';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { LoadingIndicator } from '../../../../shared/presentation/components/loading-indicator/loading-indicator';
import { ProjectLayer } from '../../../domain/model/project.entity';

/** Icon of each layer type. The same one the upload form uses. */
export const PRODUCT_ICONS: Record<ProductType, string> = {
  ORTHOMOSAIC: 'terrain',
  VEGETATION_INDEX: 'eco',
  HEATMAP: 'whatshot',
  SATELLITE_IMAGE: 'satellite',
};

/**
 * Layers of the open project, as the server lists them.
 *
 * <p><strong>Each one says what it is and from which flight.</strong> It is what
 * tells two layers of the same project apart when they share a name, which is the
 * normal case and not the exception: the issuing software names them all the same.
 *
 * <p>One visible at a time: overlapping two layers with an alpha channel produces
 * mixed colours that would read as measurements, and the pixel query would no
 * longer have an unambiguous layer to refer to.
 *
 * <p>When the active layer is a vegetation index its ramp is shown: the colour by
 * itself does not tell whether a green is 0.4 or 0.9.
 */
@Component({
  selector: 'app-layer-selector',
  imports: [Icon, LoadingIndicator, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel-section" aria-labelledby="layers-title">
      <header class="panel-section__header">
        <h2 id="layers-title" class="panel-section__title">{{ 'layers.title' | translate }}</h2>
        @if (!loading()) {
          <span class="panel-section__count">{{ layers().length }}</span>
        }
      </header>

      @if (loading()) {
        <app-loading-indicator message="layers.loading" />
      } @else if (layers().length === 0) {
        <p class="panel-text">{{ 'layers.none' | translate }}</p>
      } @else {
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
                      <span>{{ l.gsdCm }} cm/px</span>
                    }
                  </span>
                </span>
                <app-icon class="panel-row__eye"
                          [name]="l.slug === activeSlug() ? 'visibility' : 'visibility_off'" />
              </button>
            </li>
          }
        </ul>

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
    </section>
  `,
  styles: `
    .panel-row__eye { font-size: 18px; color: var(--subtle); }
    .panel-row--active .panel-row__eye { color: var(--pri); }

    .type {
      padding: 1px 6px;
      font-size: 10.5px;
      font-weight: 600;
      color: var(--ink-secondary);
      background: var(--bg-alt);
      border-radius: var(--radius-full);
    }

    /* The «·» separator of the panel must not appear after the type label. */
    .panel-row__meta > .type + span::before { content: none; margin-right: 0; }

    .legend {
      margin-top: 14px;
      padding-top: 14px;
      border-top: 1px dashed var(--border);
    }

    .legend__title {
      margin: 0 0 8px;
      font-size: 12px;
      font-weight: 600;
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
      font-size: 10.5px;
      font-variant-numeric: tabular-nums;
      color: var(--muted);
    }

    .legend__note {
      margin: 8px 0 0;
      font-size: 11.5px;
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

  /** `null` means «turn the layer off». */
  readonly select = output<ProjectLayer | null>();

  /** The visible layer is painted with the index ramp: it must be explained. */
  protected readonly activeIndex = computed(() =>
    this.layers().some((l) => l.slug === this.activeSlug() && l.representation === 'INDEX_RAMP'),
  );

  /** The gradient is built with the SAME steps as the style of the map. */
  protected readonly gradient = computed(() => {
    const steps = INDEX_RAMP.map((s) => `${s.color} ${Math.round(((s.value + 1) / 2) * 100)}%`);
    return `linear-gradient(to right, ${steps.join(', ')})`;
  });

  protected half(): string {
    return this.translate.getCurrentLang() === 'es' ? '0,5' : '0.5';
  }

  protected date(iso: string): string {
    return formatDate(iso, this.translate.getCurrentLang());
  }

  protected icon(l: ProjectLayer): string {
    return PRODUCT_ICONS[l.productType] ?? 'layers';
  }

  protected toggle(l: ProjectLayer): void {
    this.select.emit(l.slug === this.activeSlug() ? null : l);
  }
}
