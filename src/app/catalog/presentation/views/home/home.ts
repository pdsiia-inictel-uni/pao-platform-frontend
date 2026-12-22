import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { formatDate } from '../../../../shared/infrastructure/i18n/formatting';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { LayerSummary } from '../../../domain/model/raster-layer.entity';
import { LayersApi } from '../../../infrastructure/layers-api';
import { HomeCover } from './home-cover/home-cover';
import { HomeSpecies } from './home-species/home-species';
import { PhotoJourney } from './photo-journey/photo-journey';

/** Home page of the geoportal. */
@Component({
  selector: 'app-home',
  imports: [RouterLink, Icon, TranslatePipe, HomeCover, HomeSpecies, PhotoJourney],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {

  private readonly layersApi = inject(LayersApi);
  private readonly translate = inject(TranslateService);

  protected readonly layers = signal<readonly LayerSummary[]>([]);
  protected readonly loading = signal(true);


  constructor() {
    this.layersApi
      .getAll()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (layers) => {
          this.layers.set(layers);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  protected date(iso: string | null): string {
    return iso ? formatDate(iso.slice(0, 10), this.translate.getCurrentLang()) : '';
  }
}
