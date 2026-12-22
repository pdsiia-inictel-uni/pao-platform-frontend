import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { ImageProperties } from '../../../domain/model/flight.entity';
import { PHOTO_COLOR } from '../../../infrastructure/results-layer.factory';

/** Palms counted in a photo of the flight, anchored to its point on the map. */
@Component({
  selector: 'app-image-panel',
  imports: [Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="panel">
      <header class="panel__header">
        <span class="panel__dot" [style.background]="color"></span>
        <div class="panel__identity">
          <h3 class="panel__title">{{ 'image.title' | translate: { index: data().image_index } }}</h3>
          <p class="panel__file" [title]="data().filename">{{ data().filename }}</p>
        </div>
        <button type="button" class="panel__close" (click)="close.emit()" [attr.aria-label]="'image.close' | translate">
          <app-icon name="close" />
        </button>
      </header>

      <dl class="panel__metrics">
        <dt>{{ 'image.palms' | translate }}</dt>
        <dd>{{ data().palms ?? '—' }}</dd>
      </dl>

      <footer class="panel__footer">
        <span class="panel__coord">{{ coordinate() }}</span>
      </footer>
    </article>
  `,
  styles: `
    /* A block of its own: the map measures it to bring it whole on screen. */
    :host { display: block; }

    .panel {
      min-width: 15rem; max-width: 19rem;
      background: var(--card); color: var(--ink);
      border: 1px solid var(--border); border-radius: var(--radius-sm);
      box-shadow: var(--shadow-xl);
      padding: .7rem .8rem; font-size: var(--texto-sm);
    }

    .panel__header { display: flex; align-items: flex-start; gap: .5rem; }
    .panel__dot { flex: 0 0 auto; width: .8rem; height: .8rem; border-radius: 50%;
                  margin-top: .2rem; border: 1px solid rgba(255, 255, 255, .9); }
    .panel__identity { flex: 1 1 auto; min-width: 0; }
    .panel__title { margin: 0; font-size: var(--texto-base); font-weight: var(--peso-seminegrita); }
    .panel__file { margin: .1rem 0 0; font-size: var(--texto-xs); opacity: .7;
                   overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .panel__close { flex: 0 0 auto; background: transparent; border: 0; cursor: pointer;
                    color: inherit; opacity: .6; padding: .1rem; line-height: 0;
                    font-size: var(--texto-lg); }
    .panel__close:hover { opacity: 1; }

    .panel__metrics { margin: .7rem 0 0; }
    .panel__metrics dt { font-size: var(--texto-xs); color: var(--muted); }
    .panel__metrics dd { margin: .15rem 0 0; font-size: var(--texto-base); font-weight: var(--peso-seminegrita);
                         font-variant-numeric: tabular-nums; }

    .panel__footer { margin-top: .6rem; padding-top: .5rem;
                     border-top: 1px solid rgba(127, 127, 127, .2); }
    .panel__coord { font-variant-numeric: tabular-nums;
                    font-size: var(--texto-xs); opacity: .75; }
  `,
})
export class ImagePanel {
  readonly data = input.required<ImageProperties>();
  readonly lon = input.required<number>();
  readonly lat = input.required<number>();

  readonly close = output<void>();

  protected readonly color = PHOTO_COLOR;

  protected readonly coordinate = computed(
    () => `${this.lat().toFixed(6)}, ${this.lon().toFixed(6)}`,
  );
}
