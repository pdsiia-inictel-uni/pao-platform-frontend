import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { formatNumber } from '../../../../shared/infrastructure/i18n/formatting';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { LoadingIndicator } from '../../../../shared/presentation/components/loading-indicator/loading-indicator';
import { LayerDetail as LayerDetailEntity } from '../../../domain/model/raster-layer.entity';
import { LayersApi } from '../../../infrastructure/layers-api';

/**
 * Detailed card of a raster layer.
 *
 * <p>The 404 is handled here, in the view, and not as a floating notice: whoever
 * opens an old link needs a page explaining what happened and offering a way
 * back, not a notification that vanishes in five seconds. So the interceptor
 * lets the 404 through without notifying it.
 */
@Component({
  selector: 'app-layer-detail',
  imports: [RouterLink, Icon, LoadingIndicator, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './layer-detail.html',
  styleUrl: './layer-detail.scss',
})
export class LayerDetail {

  private readonly layersApi = inject(LayersApi);
  private readonly translate = inject(TranslateService);

  /** Route parameter `/layers/:slug`. */
  readonly slug = input.required<string>();

  protected readonly layer = signal<LayerDetailEntity | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);

  constructor() {
    // It also reacts when navigating from one card to another without recreating
    // the component (the router reuses the instance when only the param changes).
    effect(() => {
      const slug = this.slug();
      this.loading.set(true);
      this.notFound.set(false);

      this.layersApi.getBySlug(slug).subscribe({
        next: (layer) => {
          this.layer.set(layer);
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.layer.set(null);
          this.notFound.set(error.status === 404);
          this.loading.set(false);
        },
      });
    });
  }

  /** Area with thousands separator and four decimals, as the backend. */
  protected hectares(value: number): string {
    return formatNumber(value, this.translate.getCurrentLang(), 4);
  }

  /** Translation key of a band, or `null` if it has no translated name. */
  protected bandKey(name: string): string | null {
    const known = ['RED_BAND', 'GREEN_BAND', 'BLUE_BAND', 'ALPHA_BAND'];
    return known.includes(name.toUpperCase()) ? `bands.${name.toUpperCase()}` : null;
  }
}
