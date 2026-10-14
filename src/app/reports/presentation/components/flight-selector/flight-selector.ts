import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { formatDate } from '../../../../shared/infrastructure/i18n/formatting';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { LoadingIndicator } from '../../../../shared/presentation/components/loading-indicator/loading-indicator';
import { Flight } from '../../../domain/model/flight.entity';
import { LEGEND } from '../../../infrastructure/results-layer.factory';

/**
 * Flights of the project and legend of the results layer.
 *
 * <p><strong>One flight at a time.</strong> Two flights of the same area overlap
 * almost point by point on the ground, so overlaying them would produce a cloud
 * where it cannot be told which mark is which. Comparing versions is a question
 * —«did the coverage improve between v4 and v5?»— answered with figures, not by
 * stacking two layers.
 *
 * <p><strong>Flights without a report are listed anyway</strong>, disabled and with
 * their state. Hiding them would suggest they do not exist; showing them makes it
 * clear that they exist and that the PDF is missing.
 */
@Component({
  selector: 'app-flight-selector',
  imports: [Icon, LoadingIndicator, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel-section" aria-labelledby="flights-title">
      <header class="panel-section__header">
        <h2 id="flights-title" class="panel-section__title">{{ 'flights.title' | translate }}</h2>
        @if (!loading()) {
          <span class="panel-section__count">{{ flights().length }}</span>
        }
      </header>

      @if (loading()) {
        <app-loading-indicator message="flights.loading" />
      } @else if (flights().length === 0) {
        <p class="panel-text">{{ 'flights.none' | translate }}</p>
      } @else {
        <ul class="panel-list">
          @for (flight of flights(); track flight.flightId) {
            <li class="flight">
              <button
                type="button"
                class="panel-row"
                [class.panel-row--active]="flight.flightId === activeFlightId()"
                [disabled]="flight.reportStatus !== 'READY'"
                [attr.aria-pressed]="flight.flightId === activeFlightId()"
                [title]="titleKey(flight) | translate: { flight: flight.flightCode }"
                (click)="toggle(flight)"
              >
                <app-icon class="panel-row__icon"
                          [name]="flight.flightId === activeFlightId() ? 'visibility' : 'visibility_off'" />
                <span class="panel-row__text">
                  <span class="panel-row__title panel-code">{{ flight.flightCode }}</span>
                  <span class="panel-row__meta">
                    @if (flight.capturedOn) {
                      <span>{{ date(flight.capturedOn) }}</span>
                    }
                  </span>
                </span>
                <span [class]="'status status--' + statusClass(flight)">
                  {{ statusKey(flight) | translate }}
                </span>
              </button>

              <!--
                The upload of the PDF lives NEXT to the flight. It is independent
                of the layer: the PDF is optional and can be attached later.
              -->
              <label class="btn-icon" [title]="uploadKey(flight) | translate: { flight: flight.flightCode }">
                <input class="visually-hidden" type="file" accept="application/pdf,.pdf"
                       [attr.aria-label]="uploadKey(flight) | translate: { flight: flight.flightCode }"
                       [disabled]="uploading() === flight.flightId"
                       (change)="onFileChosen(flight, $event)" />
                <app-icon [name]="uploading() === flight.flightId
                    ? 'hourglass_empty'
                    : (flight.reportStatus ? 'refresh' : 'upload_file')" />
              </label>
            </li>
          }
        </ul>
      }

      @if (activeFlightId() !== null) {
        <div class="legend">
          <p class="legend__title">{{ 'flights.legend-title' | translate }}</p>
          <div class="ramp" role="img"
               [attr.aria-label]="'flights.legend-scale' | translate: { max: lastBand }">
            @for (band of legend.coverage; track band.color) {
              <span [style.background-color]="band.color"></span>
            }
          </div>
          <div class="ramp__marks" aria-hidden="true">
            @for (band of legend.coverage; track band.color) {
              <span>{{ band.to === null ? '≥ ' + band.from : band.from }}</span>
            }
          </div>

          <ul class="legend__categories">
            <li>
              <span class="dot" [style.background-color]="legend.failed"></span>
              <span [innerHTML]="'flights.legend-failed' | translate"></span>
            </li>
            <li>
              <span class="dot" [style.background-color]="legend.pending"></span>
              <span [innerHTML]="'flights.legend-pending' | translate"></span>
            </li>
          </ul>

          @if (totalPoints() !== null) {
            <dl class="figures figures--two">
              <div><dt>{{ 'flights.images' | translate }}</dt><dd>{{ totalPoints() }}</dd></div>
              <div>
                <dt>{{ 'flights.unprocessed' | translate }}</dt>
                <dd [class.figure--alert]="failed() > 0">{{ failed() }}</dd>
              </div>
            </dl>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .flight { display: flex; align-items: center; gap: 2px; }
    .flight .panel-row { flex: 1 1 auto; min-width: 0; }

    /* ── Legend ── */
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
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      height: 10px;
      overflow: hidden;
      border-radius: 3px;
    }

    .ramp__marks {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      margin-top: 4px;
      font-size: 10.5px;
      font-variant-numeric: tabular-nums;
      color: var(--muted);
    }

    .legend__categories {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 12px 0 0;
      padding: 0;
    }

    .legend__categories li {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      font-size: 12px;
      line-height: 1.4;
      color: var(--muted);
    }

    .legend__categories ::ng-deep strong { font-weight: 600; color: var(--ink); }

    .dot {
      flex-shrink: 0;
      width: 11px;
      height: 11px;
      margin-top: 3px;
      border: 2px solid #fff;
      border-radius: 50%;
      box-shadow: 0 0 0 1px var(--border);
    }
  `,
})
export class FlightSelector {
  private readonly translate = inject(TranslateService);

  readonly flights = input.required<readonly Flight[]>();
  readonly loading = input(false);
  readonly activeFlightId = input<number | null>(null);
  readonly totalPoints = input<number | null>(null);
  readonly failed = input(0);
  /** Flight whose report is being uploaded, to disable its button. */
  readonly uploading = input<number | null>(null);

  /** `null` means «turn the layer off». */
  readonly select = output<Flight | null>();
  readonly uploadReport = output<{ flight: Flight; file: File }>();

  protected readonly legend = LEGEND;
  protected readonly lastBand = LEGEND.coverage[LEGEND.coverage.length - 1].from;

  protected date(iso: string): string {
    return formatDate(iso, this.translate.getCurrentLang());
  }

  /**
   * Only a READY report has points to paint: the button of the others is
   * disabled. A PROCESSING one has not written them yet and a FAILED one never
   * will; leaving it active would show an empty map without explaining why.
   */
  protected toggle(flight: Flight): void {
    this.select.emit(flight.flightId === this.activeFlightId() ? null : flight);
  }

  protected onFileChosen(flight: Flight, event: Event): void {
    const field = event.target as HTMLInputElement;
    const file = field.files?.[0];
    if (file) {
      this.uploadReport.emit({ flight, file });
    }
    // Cleared so that choosing the SAME file again fires the event again: without
    // it, retrying after a failure would do nothing.
    field.value = '';
  }

  protected uploadKey(flight: Flight): string {
    return flight.reportStatus ? 'flights.replace-report' : 'flights.upload-report';
  }

  /** A report extracted but not indexed yet does not allow the chat yet. */
  protected statusClass(flight: Flight): string {
    if (flight.reportStatus === 'READY' && flight.indexStatus === 'FAILED') {
      return 'failed';
    }
    if (flight.reportStatus === 'READY' && flight.indexStatus && flight.indexStatus !== 'READY') {
      return 'pending';
    }
    switch (flight.reportStatus) {
      case 'READY': return 'ready';
      case 'FAILED': return 'failed';
      case null: return 'absent';
      default: return 'pending';
    }
  }

  protected statusKey(flight: Flight): string {
    if (flight.reportStatus === 'READY' && flight.indexStatus === 'FAILED') {
      return 'flights.status.no-index';
    }
    if (flight.reportStatus === 'READY' && flight.indexStatus && flight.indexStatus !== 'READY') {
      return 'flights.status.indexing';
    }
    switch (flight.reportStatus) {
      case 'READY': return 'flights.status.ready';
      case 'FAILED': return 'flights.status.failed';
      case 'PROCESSING': return 'flights.status.processing';
      case 'PENDING': return 'flights.status.queued';
      default: return 'flights.status.no-report';
    }
  }

  protected titleKey(flight: Flight): string {
    if (flight.reportStatus === 'READY') {
      return 'flights.title-ready';
    }
    if (flight.reportStatus === null) {
      return 'flights.title-no-report';
    }
    if (flight.reportStatus === 'FAILED') {
      return 'flights.title-failed';
    }
    return 'flights.title-processing';
  }
}
