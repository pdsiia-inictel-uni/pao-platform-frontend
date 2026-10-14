import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { ProjectLayer } from '../../../../projects/domain/model/project.entity';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { Severity, Validation } from '../../../domain/model/flight.entity';

/**
 * Consistency between the report and the layer of the flight.
 *
 * <p><strong>Which error it makes visible.</strong> That the layer published for a
 * flight is the one of another flight. Nothing breaks: the map is painted, the
 * points are painted, everything works — and what is being looked at is not the
 * ground the report talks about. Without this panel there would be no way to
 * find out.
 *
 * <p><strong>The correct state takes one line.</strong> A flashy «all correct»
 * becomes invisible in a week, and then the day it says something else is not
 * seen either. The warnings, on the other hand, take room.
 */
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

          <!--
            Linking from here: it is where the user finds out it is missing, and
            forcing them to look for another screen to solve it is where the task
            gets abandoned.
          -->
          @if (needsLink() && candidates().length > 0) {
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

        <!-- What was compared, always available: a warning that cannot be
             checked forces people to believe it. -->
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
      font-size: 12.5px;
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
      font-size: 13px;
      font-weight: 600;
      color: var(--ink);
    }

    .notice__findings {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 4px 0 0;
      padding-left: 16px;
    }

    .notice__findings li { font-size: 12.5px; line-height: 1.45; }

    .link { margin: 12px 0 6px; }

    .link__action {
      font-size: 12px;
      font-weight: 600;
      color: var(--pri);
    }

    .compared { margin-top: 12px; font-size: 12px; }

    .compared summary {
      cursor: pointer;
      color: var(--muted);
    }

    .compared summary:hover { color: var(--ink); }

    .compared dl { display: grid; gap: 4px; margin: 8px 0 0; }

    .compared dt {
      margin-top: 4px;
      font-size: 10.5px;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--muted);
    }

    .compared dd { display: flex; flex-wrap: wrap; gap: 4px; margin: 0; }

    .compared dd span {
      padding: 1px 6px;
      font-family: var(--mono);
      font-size: 11px;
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
