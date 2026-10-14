import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { formatNumber } from '../../../../shared/infrastructure/i18n/formatting';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { ImageProperties } from '../../../domain/model/flight.entity';
import { colorForStatus } from '../../../infrastructure/results-layer.factory';

/** Metrics of an image of the flight, anchored to its point on the map. */
@Component({
  selector: 'app-image-panel',
  imports: [Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="panel" [class.panel--failed]="failed()">
      <header class="panel__header">
        <span class="panel__dot" [style.background]="color()"></span>
        <div class="panel__identity">
          <h3 class="panel__title">{{ 'image.title' | translate: { index: data().image_index } }}</h3>
          <p class="panel__file" [title]="data().filename">{{ data().filename }}</p>
        </div>
        <button type="button" class="panel__close" (click)="close.emit()" [attr.aria-label]="'image.close' | translate">
          <app-icon name="close" />
        </button>
      </header>

      @if (failed()) {
        <!--
          The text matters. «No data» would suggest there is nothing there; what
          happens is that the drone DID fly that point and the processing could
          not measure it. And a 0 % would be plainly false.
        -->
        <p class="panel__notice">
          <app-icon name="warning_amber" />
          {{ 'image.failed' | translate }}
        </p>
      } @else {
        <dl class="panel__metrics">
          <div>
            <dt>{{ 'image.coverage' | translate }}</dt>
            <dd>{{ number(data().coverage_pct) }} <span>%</span></dd>
          </div>
          <div>
            <dt>{{ 'image.area' | translate }}</dt>
            <dd>{{ number(data().area_m2) }} <span>m²</span></dd>
          </div>
          <div>
            <dt>{{ 'image.trees' | translate }}</dt>
            <dd>{{ data().tree_count ?? '—' }}</dd>
          </div>
        </dl>
      }

      <footer class="panel__footer">
        <span class="panel__coord">{{ coordinate() }}</span>
      </footer>
    </article>
  `,
  styles: `
    .panel {
      min-width: 15rem; max-width: 19rem;
      background: var(--card); color: var(--ink);
      border: 1px solid var(--border); border-radius: var(--radius-sm);
      box-shadow: var(--shadow-xl);
      padding: .7rem .8rem; font-size: .82rem;
    }
    .panel--failed { border-color: rgba(220, 38, 38, .5); }

    .panel__header { display: flex; align-items: flex-start; gap: .5rem; }
    .panel__dot { flex: 0 0 auto; width: .8rem; height: .8rem; border-radius: 50%;
                  margin-top: .2rem; border: 1px solid rgba(255, 255, 255, .9); }
    .panel__identity { flex: 1 1 auto; min-width: 0; }
    .panel__title { margin: 0; font-size: .9rem; font-weight: 600; }
    .panel__file { margin: .1rem 0 0; font-size: .7rem; opacity: .7;
                   overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .panel__close { flex: 0 0 auto; background: transparent; border: 0; cursor: pointer;
                    color: inherit; opacity: .6; padding: .1rem; line-height: 0;
                    font-size: 18px; }
    .panel__close:hover { opacity: 1; }

    .panel__notice { display: flex; gap: .4rem; align-items: flex-start;
                     margin: .6rem 0 0; padding: .5rem .6rem; border-radius: .4rem;
                     background: var(--danger-bg); color: #b91c1c; font-size: .78rem; }
    .panel__notice app-icon { flex: 0 0 auto; font-size: 16px; }

    .panel__metrics { display: grid; grid-template-columns: 1fr 1fr 1fr;
                      gap: .5rem; margin: .7rem 0 0; }
    .panel__metrics div { min-width: 0; }
    .panel__metrics dt { font-size: .68rem; text-transform: uppercase;
                         letter-spacing: .03em; opacity: .65; }
    .panel__metrics dd { margin: .15rem 0 0; font-size: .95rem; font-weight: 600;
                         font-variant-numeric: tabular-nums; }
    .panel__metrics dd span { font-size: .7rem; font-weight: 400; opacity: .7; }

    .panel__footer { margin-top: .6rem; padding-top: .5rem;
                     border-top: 1px solid rgba(127, 127, 127, .2); }
    .panel__coord { font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
                    font-size: .7rem; opacity: .75; }
  `,
})
export class ImagePanel {
  private readonly translate = inject(TranslateService);

  readonly data = input.required<ImageProperties>();
  readonly lon = input.required<number>();
  readonly lat = input.required<number>();

  readonly close = output<void>();

  protected readonly failed = computed(() => this.data().status !== 'OK');

  protected readonly color = computed(() =>
    colorForStatus(this.data().status, this.data().coverage_pct),
  );

  protected readonly coordinate = computed(
    () => `${this.lat().toFixed(6)}, ${this.lon().toFixed(6)}`,
  );

  /** `—` and not `0` when the value is missing: they are different things and read differently. */
  protected number(value: number | null): string {
    return value === null ? '—' : formatNumber(value, this.translate.getCurrentLang(), 2);
  }
}
