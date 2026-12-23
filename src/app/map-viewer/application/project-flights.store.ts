import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';

import { AnswerPoint } from '../../reports/domain/model/chat.entity';
import {
  Flight,
  INDEX_POLL_MS,
  MAX_INDEX_POLLS,
  chatReady,
  isIndexing,
} from '../../reports/domain/model/flight.entity';
import { ReportsApi } from '../../reports/infrastructure/reports-api';
import { ToastStore } from '../../shared/application/toast.store';
import { GeographicPoint, MapService, ResultHit } from '../infrastructure/map.service';

/** Flights of the open project: their indexing, the one on the map and its selected photo. */
@Injectable()
export class ProjectFlightsStore {
  private readonly api = inject(ReportsApi);
  private readonly map = inject(MapService);
  private readonly toasts = inject(ToastStore);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  private projectId: number | null = null;
  private pollTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly indexedSubject = new Subject<void>();

  /** A report finished indexing, well or badly, while it was being followed. */
  readonly indexed$ = this.indexedSubject.asObservable();

  readonly flights = signal<readonly Flight[]>([]);
  readonly loading = signal(true);
  readonly active = signal<Flight | null>(null);
  readonly totalPoints = signal<number | null>(null);
  readonly selectedImage = signal<ResultHit | null>(null);

  constructor() {
    this.map.resultsLoaded$.pipe(takeUntilDestroyed()).subscribe((count) => {
      if (count === null) {
        this.toasts.error(this.t('viewer.results-failed'));
        this.show(null);
      } else {
        this.totalPoints.set(count);
      }
    });
    this.destroyRef.onDestroy(() => clearTimeout(this.pollTimer));
  }

  /** While a report is being indexed it asks again: it may have been uploaded in another tab. */
  load(projectId: number, polls = 0): void {
    clearTimeout(this.pollTimer);
    this.projectId = projectId;
    if (polls === 0) {
      this.loading.set(true);
    }
    this.api.getFlights(projectId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (flights) => {
          if (projectId === this.projectId) {
            this.flights.set(flights);
            this.loading.set(false);
            this.followIndexing(projectId, flights, polls);
          }
        },
        error: () => {
          if (projectId !== this.projectId) {
            return;
          }
          // A failed poll keeps what is on screen.
          if (polls === 0) {
            this.flights.set([]);
          }
          this.loading.set(false);
        },
      });
  }

  clear(): void {
    clearTimeout(this.pollTimer);
    this.projectId = null;
    this.flights.set([]);
    this.show(null);
  }

  /** Puts the photos of a flight on the map; `null` takes them away. */
  show(flight: Flight | null): void {
    this.closeImage();
    this.totalPoints.set(null);
    this.active.set(flight);
    if (flight && this.projectId !== null) {
      this.map.mountResults(this.api.resultsUrl(this.projectId, flight.flightId));
    } else {
      this.map.unmountResults();
    }
  }

  /** @returns `true` if there was a photo at the point. */
  selectImageAt(point: GeographicPoint): boolean {
    const hit = this.map.resultAt(point);
    if (hit) {
      this.selectedImage.set(hit);
    }
    return hit !== null;
  }

  flyTo(point: AnswerPoint): void {
    this.map.flyTo(point);
    const properties = this.map.resultByIndex(point.imageIndex);
    if (properties) {
      this.selectedImage.set({
        properties, lon: point.lon, lat: point.lat, coordinate: this.map.toViewCoordinate(point),
      });
    }
  }

  closeImage(): void {
    this.selectedImage.set(null);
  }

  private followIndexing(projectId: number, flights: readonly Flight[], polls: number): void {
    if (flights.some(isIndexing)) {
      if (polls < MAX_INDEX_POLLS) {
        this.pollTimer = setTimeout(() => this.load(projectId, polls + 1), INDEX_POLL_MS);
      } else {
        this.toasts.info(this.t('viewer.still-processing'));
      }
      return;
    }
    if (polls === 0) {
      return;
    }
    this.indexedSubject.next();
    if (flights.some(chatReady)) {
      this.toasts.success(this.t('viewer.chat-ready'));
    } else {
      this.toasts.warning(this.t('files.report-failed'));
    }
  }

  private t(key: string): string {
    return this.translate.instant(key);
  }
}
