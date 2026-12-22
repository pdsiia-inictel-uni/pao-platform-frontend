import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Flight } from '../domain/model/flight.entity';

/** Flight results, through the backend. */
@Injectable({ providedIn: 'root' })
export class ReportsApi {
  private readonly http = inject(HttpClient);

  private base(projectId: number): string {
    return `${environment.apiUrl}/projects/${projectId}/flights`;
  }

  getFlights(projectId: number): Observable<Flight[]> {
    return this.http.get<Flight[]>(this.base(projectId));
  }

  /** URL consumed directly by the OpenLayers `VectorSource`. */
  resultsUrl(projectId: number, flightId: number): string {
    return `${this.base(projectId)}/${flightId}/image-results.geojson`;
  }

  /** Deletes the report with its flight, its results and its chat. */
  deleteReport(projectId: number, flightId: number): Observable<void> {
    return this.http.delete<void>(`${this.base(projectId)}/${flightId}/report`);
  }
}
