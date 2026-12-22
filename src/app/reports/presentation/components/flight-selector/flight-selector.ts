import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { formatDate } from '../../../../shared/infrastructure/i18n/formatting';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { LoadingIndicator } from '../../../../shared/presentation/components/loading-indicator/loading-indicator';
import { Flight, canUploadReport, isPalmInventory } from '../../../domain/model/flight.entity';
import { LEGEND } from '../../../infrastructure/results-layer.factory';

/** Flights of the project and legend of the results layer. */
@Component({
  selector: 'app-flight-selector',
  imports: [Icon, LoadingIndicator, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel-section" [attr.aria-label]="'flights.title' | translate">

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

            </li>
          }
        </ul>
      }

      <!-- One PDF per project: its flight registers itself. -->
      @if (offerUpload()) {
        <label class="btn btn--primary btn--block upload-report" [class.upload-report--busy]="busy()">
          <input class="visually-hidden" type="file" accept="application/pdf,.pdf"
                 [disabled]="busy()" (change)="onFileChosen($event)" />
          <app-icon [name]="busy() ? 'hourglass_empty' : 'upload_file'" />
          {{ (busy() ? 'files.pdf-reading' : 'files.pdf-upload') | translate }}
        </label>
      }

      @if (activeFlightId() !== null) {
        <div class="legend">
          @if (inventory()) {
            <ul class="legend__categories">
              <li>
                <span class="dot" [style.background-color]="legend.counted"></span>
                <span>{{ 'flights.legend-photo' | translate }}</span>
              </li>
            </ul>
          } @else {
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
          }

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

    .upload-report { margin-top: 12px; }
    .upload-report:focus-within { outline: 2px solid var(--pri); outline-offset: 2px; }
    .upload-report--busy { opacity: 0.6; cursor: progress; }

    /* ── Legend ── */
    .legend {
      margin-top: 14px;
      padding-top: 14px;
      border-top: 1px dashed var(--border);
    }

    .legend__title {
      margin: 0 0 8px;
      font-size: var(--texto-xs);
      font-weight: var(--peso-seminegrita);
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
      font-size: var(--texto-xs);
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
      font-size: var(--texto-xs);
      line-height: 1.4;
      color: var(--muted);
    }

    .legend__categories ::ng-deep strong { font-weight: var(--peso-seminegrita); color: var(--ink); }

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
  /** Only the owner and the administrator upload the PDF. */
  readonly editable = input(false);
  /** Some file of the project is being uploaded. */
  readonly busy = input(false);

  /** `null` means «turn the layer off». */
  readonly select = output<Flight | null>();
  readonly uploadReport = output<File>();

  protected readonly offerUpload = computed(() =>
    this.editable() && !this.loading() && canUploadReport(this.flights()));

  protected readonly inventory = computed(() =>
    isPalmInventory(this.flights().find((f) => f.flightId === this.activeFlightId())),
  );

  protected readonly legend = LEGEND;
  protected readonly lastBand = LEGEND.coverage[LEGEND.coverage.length - 1].from;

  protected date(iso: string): string {
    return formatDate(iso, this.translate.getCurrentLang());
  }

  /** Only a READY report has points to paint: the button of the others is disabled. */
  protected toggle(flight: Flight): void {
    this.select.emit(flight.flightId === this.activeFlightId() ? null : flight);
  }

  protected onFileChosen(event: Event): void {
    const field = event.target as HTMLInputElement;
    const file = field.files?.[0];
    if (file) {
      this.uploadReport.emit(file);
    }
    field.value = '';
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
