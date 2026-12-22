import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { formatDate } from '../../../../shared/infrastructure/i18n/formatting';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { LoadingIndicator } from '../../../../shared/presentation/components/loading-indicator/loading-indicator';
import { Flight, canUploadReport, isIndexing } from '../../../domain/model/flight.entity';
import { IndexProgress } from '../index-progress/index-progress';
import { PHOTO_COLOR } from '../../../infrastructure/results-layer.factory';

/** Flights of the project and legend of the results layer. */
@Component({
  selector: 'app-flight-selector',
  imports: [Icon, IndexProgress, LoadingIndicator, TranslatePipe],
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
                [disabled]="flight.reportId === null"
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
            @if (indexing(flight)) {
              <li class="indexing"><app-index-progress [percent]="flight.indexProgress" /></li>
            }
          }
        </ul>
      }

      <!-- One report per project: its flight registers itself. -->
      @if (offerUpload()) {
        <label class="btn btn--primary btn--block upload-report" [class.upload-report--busy]="busy()">
          <input class="visually-hidden" type="file" accept="application/json,.json"
                 [disabled]="busy()" (change)="onFileChosen($event)" />
          <app-icon [name]="busy() ? 'hourglass_empty' : 'upload_file'" />
          {{ (busy() ? 'files.report-reading' : 'files.report-upload') | translate }}
        </label>
      }

      @if (activeFlightId() !== null) {
        <div class="legend">
          <p class="legend__photo">
            <span class="dot" [style.background-color]="photoColor"></span>
            <span>{{ 'flights.legend-photo' | translate }}</span>
          </p>

          @if (totalPoints() !== null) {
            <dl class="figures">
              <div><dt>{{ 'flights.images' | translate }}</dt><dd>{{ totalPoints() }}</dd></div>
            </dl>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .flight { display: flex; align-items: center; gap: 2px; }
    .flight .panel-row { flex: 1 1 auto; min-width: 0; }

    .indexing { padding: 8px 10px 4px; }

    .upload-report { margin-top: 12px; }
    .upload-report:focus-within { outline: 2px solid var(--pri); outline-offset: 2px; }
    .upload-report--busy { opacity: 0.6; cursor: progress; }

    /* ── Legend ── */
    .legend {
      margin-top: 14px;
      padding-top: 14px;
      border-top: 1px dashed var(--border);
    }

    .legend__photo {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin: 0 0 12px;
      font-size: var(--texto-xs);
      line-height: 1.4;
      color: var(--muted);
    }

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
  /** Only the owner and the administrator upload the report. */
  readonly editable = input(false);
  /** Some file of the project is being uploaded. */
  readonly busy = input(false);

  /** `null` means «turn the layer off». */
  readonly select = output<Flight | null>();
  readonly uploadReport = output<File>();

  protected readonly offerUpload = computed(() =>
    this.editable() && !this.loading() && canUploadReport(this.flights()));

  protected readonly indexing = isIndexing;
  protected readonly photoColor = PHOTO_COLOR;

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

  /** A report that is not indexed yet does not allow the chat yet. */
  protected statusClass(flight: Flight): 'absent' | 'pending' | 'failed' | 'ready' {
    if (flight.reportId === null) {
      return 'absent';
    }
    if (isIndexing(flight)) {
      return 'pending';
    }
    return canUploadReport([flight]) ? 'failed' : 'ready';
  }

  protected statusKey(flight: Flight): string {
    return `flights.status.${this.statusClass(flight)}`;
  }

  protected titleKey(flight: Flight): string {
    return flight.reportId === null ? 'flights.title-no-report' : 'flights.title-ready';
  }
}
