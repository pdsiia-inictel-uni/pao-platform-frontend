import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

/** How far the server is with the chat of a report. */
@Component({
  selector: 'app-index-progress',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="label">
      <span role="status">{{ 'files.report-processing' | translate }}</span>
      @if (percent()) {
        <span class="percent">{{ percent() }} %</span>
      }
    </p>
    <!-- Without a value the browser draws it moving: working, but how far is not known yet. -->
    <progress max="100" [attr.value]="percent() || null"
              [attr.aria-label]="'files.report-processing' | translate"></progress>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .label { display: flex; justify-content: space-between; gap: 12px; margin: 0 0 6px;
             font-size: var(--texto-sm); color: var(--muted); }
    .percent { font-weight: var(--peso-seminegrita); color: var(--ink); font-variant-numeric: tabular-nums; }
    progress { display: block; width: 100%; height: 8px; accent-color: var(--pri); }
  `,
})
export class IndexProgress {
  /** 0 to 100; `null` when the server does not know it. */
  readonly percent = input<number | null>(null);
}
