import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { formatNumber } from '../../../../shared/infrastructure/i18n/formatting';
import { SpeciesCount } from '../../../domain/model/palm-inventory';

@Component({
  selector: 'app-palm-inventory-panel',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="inventory" role="group" [attr.aria-label]="'layers.species-legend' | translate: { title: title() }">
      <ul class="species">
        @for (s of rows(); track s.key) {
          <li>
            <button type="button" class="species__row"
                    [class.species__row--off]="s.off"
                    [attr.aria-pressed]="!s.off"
                    [title]="((s.off ? 'layers.species-show' : 'layers.species-hide') | translate: { name: s.label }) + ' (' + s.scientific + ')'"
                    (click)="toggleSpecies.emit(s.key)">
              <span class="species__dot" [style.background]="s.color"></span>
              <span class="species__name">{{ s.label }}</span>
              <span class="species__count">
                {{ number(s.shown) }}
                @if (s.shown !== s.count) { <span class="species__of">/ {{ number(s.count) }}</span> }
              </span>
            </button>
          </li>
        }
      </ul>

      <div class="inventory__actions">
        <span class="inventory__total" aria-live="polite">
          {{ 'layers.species-total' | translate: { count: number(shownTotal()), total: number(total()) } }}
        </span>
        @if (filtered()) {
          <button type="button" class="link-button" (click)="reset.emit()">
            {{ 'inventory.reset' | translate }}
          </button>
        }
      </div>
    </div>
  `,
  styles: `
    .inventory { margin: 2px 0 8px 30px; }

    .species { list-style: none; margin: 0; padding: 0; display: grid; gap: 1px; }

    .species__row {
      display: grid;
      grid-template-columns: 10px minmax(0, 1fr) auto;
      align-items: center;
      column-gap: 10px;
      width: 100%;
      padding: 6px 8px;
      background: transparent;
      border: 0;
      border-radius: 6px;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
      transition: background-color .15s ease, opacity .15s ease;
    }
    .species__row:hover { background: var(--bg-alt); }

    .species__dot { width: 10px; height: 10px; border-radius: 50%; }
    .species__name { font-size: var(--texto-sm); color: var(--ink); }
    .species__count { font-size: var(--texto-sm); font-weight: var(--peso-seminegrita); color: var(--ink); font-variant-numeric: tabular-nums; }
    .species__of { font-weight: var(--peso-medio); color: var(--muted); }

    /* Off: still listed, so it can be turned back on, but clearly not on the map. */
    .species__row--off { opacity: .45; }
    .species__row--off .species__dot { background: transparent !important; box-shadow: inset 0 0 0 2px var(--muted); }
    .species__row--off .species__name { text-decoration: line-through; }

    /* ── Total and reset ── */
    .inventory__actions { display: flex; align-items: center; gap: 4px 12px; margin: 4px 0 0; padding: 0 0 0 8px; }
    .inventory__total { flex: 1; font-size: var(--texto-xs); color: var(--muted); }

    .link-button {
      padding: 0;
      font: inherit;
      font-size: var(--texto-xs);
      font-weight: var(--peso-seminegrita);
      color: var(--pri);
      text-decoration: underline;
      text-underline-offset: 3px;
      background: none;
      border: 0;
      cursor: pointer;
    }

    @media (prefers-reduced-motion: reduce) {
      .species__row { transition: none; }
    }
  `,
})
export class PalmInventoryPanel {
  private readonly translate = inject(TranslateService);

  readonly title = input.required<string>();
  readonly species = input.required<readonly SpeciesCount[]>();
  readonly hidden = input<ReadonlySet<string>>(new Set());

  readonly toggleSpecies = output<string>();
  /** Every species on again. */
  readonly reset = output<void>();

  /** Each species, and whether the reader turned it off. */
  protected readonly rows = computed(() => {
    const hidden = this.hidden();
    return this.species().map((s) => ({ ...s, off: hidden.has(s.key), shown: s.count }));
  });

  protected readonly total = computed(() => this.species().reduce((sum, s) => sum + s.count, 0));
  protected readonly shownTotal = computed(() =>
    this.rows().reduce((sum, r) => sum + (r.off ? 0 : r.shown), 0),
  );

  protected readonly filtered = computed(() => this.hidden().size > 0);

  protected number(n: number): string {
    return formatNumber(n, this.translate.getCurrentLang());
  }
}
