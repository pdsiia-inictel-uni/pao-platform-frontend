import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { ProjectLayer } from '../../../../projects/domain/model/project.entity';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { Severity, Validation } from '../../../domain/model/flight.entity';

/** Consistency between the report and the layer of the flight. */
@Component({
  selector: 'app-consistency-panel',
  imports: [Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (validation(); as v) {
      <section class="panel-section" aria-labelledby="consistency-title">
        <header class="panel-section__header">
          <h2 id="consistency-title" class="panel-section__title">{{ 'consistency.title' | translate }}</h2>
        </header>

        @if (worst() === 'OK') {
          <p class="correct">
            <app-icon name="check_circle" />
            {{ 'consistency.correct' | translate }}
          </p>
        } @else {
          <div class="notice" [class.notice--severe]="worst() === 'SEVERE'" role="status">
            <app-icon [name]="worst() === 'SEVERE' ? 'error_outline' : 'warning_amber'" />
            <div>
              <p class="notice__title">
                {{ (worst() === 'SEVERE' ? 'consistency.check-layer' : 'consistency.flight-check') | translate }}
              </p>
              <ul class="notice__findings">
                @for (f of v.findings; track f.code) {
                  <li>{{ f.message }}</li>
                }
              </ul>
            </div>
          </div>

          @if (editable() && needsLink() && candidates().length > 0) {
            <p class="panel-text link">{{ 'consistency.link-hint' | translate }}</p>
            <ul class="panel-list">
              @for (l of candidates(); track l.slug) {
                <li>
                  <button type="button" class="panel-row" [disabled]="linking() === l.slug"
                          (click)="link.emit(l.slug)">
                    <app-icon class="panel-row__icon"
                              [name]="linking() === l.slug ? 'hourglass_empty' : 'layers'" />
                    <span class="panel-row__text">
                      <span class="panel-row__title">{{ l.title }}</span>
                      @if (l.flightCode) {
                        <span class="panel-row__meta">
                          <span>{{ 'consistency.linked-to' | translate }} <span class="panel-code">{{ l.flightCode }}</span></span>
                        </span>
                      }
                    </span>
                    <span class="link__action">{{ 'consistency.link' | translate }}</span>
                  </button>
                </li>
              }
            </ul>
          }
        }

        <!-- What was compared, always available: a warning that cannot be checked forces people to believe it. -->
        <details class="compared">
          <summary>{{ 'consistency.see-compared' | translate }}</summary>
          <dl>
            <dt>{{ 'consistency.report-declares' | translate }}</dt>
            <dd>
              @for (a of declared(); track a) { <span>{{ a }}</span> }
            </dd>
            <dt>{{ 'consistency.published' | translate }}</dt>
            <dd>
              @if (v.published.length === 0) {
                <span class="compared__empty">{{ 'consistency.nothing' | translate }}</span>
              } @else {
                @for (l of v.published; track l.slug) { <span>{{ l.title }}</span> }
              }
            </dd>
          </dl>
        </details>
      </section>
    }
  `,
  styles: `
    .correct {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      font-size: var(--texto-sm);
      color: var(--success);
    }

    .correct app-icon { font-size: 17px; }

    .notice {
      display: flex;
      gap: 10px;
      padding: 10px 12px;
      background: #FFFBEB;
      border: 1px solid #FDE68A;
      border-left: 3px solid var(--warning);
      border-radius: 6px;
    }

    .notice > app-icon { flex-shrink: 0; margin-top: 1px; font-size: 18px; color: var(--warning); }

    .notice--severe {
      background: var(--danger-bg);
      border-color: #FECACA;
      border-left-color: var(--danger);
    }

    .notice--severe > app-icon { color: var(--danger); }

    .notice__title {
      margin: 0;
      font-size: var(--texto-sm);
      font-weight: var(--peso-seminegrita);
      color: var(--ink);
    }

    .notice__findings {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 4px 0 0;
      padding-left: 16px;
    }

    .notice__findings li { font-size: var(--texto-sm); line-height: 1.45; }

    .link { margin: 12px 0 6px; }

    .link__action {
      font-size: var(--texto-xs);
      font-weight: var(--peso-seminegrita);
      color: var(--pri);
    }

    .compared { margin-top: 12px; font-size: var(--texto-xs); }

    .compared summary {
      cursor: pointer;
      color: var(--muted);
    }

    .compared summary:hover { color: var(--ink); }

    .compared dl { display: grid; gap: 4px; margin: 8px 0 0; }

    .compared dt {
      margin-top: 4px;
      font-size: var(--texto-xs);
      font-weight: var(--peso-seminegrita);
      color: var(--muted);
    }

    .compared dd { display: flex; flex-wrap: wrap; gap: 4px; margin: 0; }

    .compared dd span {
      padding: 1px 6px;
      font-variant-numeric: tabular-nums;
      font-size: var(--texto-xs);
      background: var(--bg-alt);
      border: 1px solid var(--border);
      border-radius: 4px;
    }

    .compared dd .compared__empty {
      font-family: var(--font);
      font-style: italic;
      color: var(--muted);
      background: transparent;
      border: 0;
    }
  `,
})
export class ConsistencyPanel {
  readonly validation = input<Validation | null>(null);
  /** Layers of the project: the candidates to be linked to the flight. */
  readonly layers = input<readonly ProjectLayer[]>([]);
  readonly linking = input<string | null>(null);

  readonly link = output<string>();
  /** Linking a layer changes the project: only for its owner and the administrator. */
  readonly editable = input(false);

  /** The worst severity rules: it decides the colour and the headline. */
  protected readonly worst = computed<Severity>(() => {
    const findings = this.validation()?.findings ?? [];
    if (findings.some((f) => f.severity === 'SEVERE')) return 'SEVERE';
    if (findings.some((f) => f.severity === 'WARNING')) return 'WARNING';
    return 'OK';
  });

  protected readonly declared = computed(() =>
    Object.values(this.validation()?.declared ?? {}).sort(),
  );

  protected readonly needsLink = computed(() =>
    (this.validation()?.findings ?? []).some((f) => f.code === 'NO_LAYER'),
  );

  /** The ones of the project not published for this flight yet. */
  protected readonly candidates = computed(() => {
    const alreadyLinked = new Set((this.validation()?.published ?? []).map((l) => l.slug));
    return this.layers().filter((l) => !alreadyLinked.has(l.slug));
  });
}
