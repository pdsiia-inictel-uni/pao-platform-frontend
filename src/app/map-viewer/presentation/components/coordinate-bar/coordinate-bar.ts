import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { UtmCoordinate, formatDegrees, formatMetres } from '../../../../shared/infrastructure/geo/utm';
import { Icon } from '../../../../shared/presentation/components/icon/icon';

export interface CursorReading {
  readonly lon: number;
  readonly lat: number;
  readonly utm: UtmCoordinate;
}

/**
 * Reading of the coordinates under the pointer, in WGS84 and UTM.
 *
 * <p>Computed in the client with the same algorithm the backend uses for the pixel
 * sample (`shared/infrastructure/geo/utm.ts`), so the value seen while moving the
 * mouse matches exactly the one returned by the query on click.
 */
@Component({
  selector: 'app-coordinate-bar',
  imports: [Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (reading(); as r) {
      <div class="bar" role="status" aria-live="off">
        <app-icon name="my_location" />
        <span class="pair">
          <span class="key">{{ 'coordinates.lon-lat' | translate }}</span>
          <span class="value">{{ degrees(r.lon) }}, {{ degrees(r.lat) }}</span>
        </span>
        <span class="separator" aria-hidden="true"></span>
        <span class="pair">
          <span class="key">UTM {{ r.utm.designation }}</span>
          <span class="value">{{ metres(r.utm.easting) }} E · {{ metres(r.utm.northing) }} N</span>
        </span>
      </div>
    }
  `,
  styles: `
    .bar {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 12px;
      background: rgba(255, 255, 255, 0.94);
      border: 1px solid var(--border);
      border-radius: var(--radius-full);
      box-shadow: var(--shadow-md);
      font-size: 11.5px;
      white-space: nowrap;
    }

    app-icon { font-size: 16px; color: var(--pri); }

    .pair { display: flex; align-items: baseline; gap: 6px; }

    .key {
      font-weight: 700;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.04em;
      font-size: 10px;
    }

    .value {
      font-family: var(--mono);
      color: var(--ink);
    }

    .separator {
      width: 1px;
      height: 14px;
      background: var(--border);
    }

    /* On narrow screens the bar would take the whole width: only lon/lat is kept,
       which is the reading needed almost always. */
    @media (max-width: 720px) {
      .separator, .pair:last-child { display: none; }
    }
  `,
})
export class CoordinateBar {
  private readonly translate = inject(TranslateService);

  readonly reading = input<CursorReading | null>(null);

  protected readonly degrees = formatDegrees;

  protected metres(value: number): string {
    return formatMetres(value, this.translate.getCurrentLang());
  }
}
