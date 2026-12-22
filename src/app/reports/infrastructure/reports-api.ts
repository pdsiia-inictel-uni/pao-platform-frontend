import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Flight, ReportDetail, Validation } from '../domain/model/flight.entity';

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

  /** A page of the confirmed PDF, as an image. */
  reportPageUrl(projectId: number, flightId: number, page: number): string {
    return `${this.base(projectId)}/${flightId}/report/pages/${page}`;
  }

  getReportStatus(projectId: number, flightId: number): Observable<ReportDetail> {
    return this.http.get<ReportDetail>(`${this.base(projectId)}/${flightId}/report/status`);
  }

  /** Is the layer published for this flight the one the report describes? */
  getValidation(projectId: number, flightId: number): Observable<Validation> {
    return this.http.get<Validation>(`${this.base(projectId)}/${flightId}/validation`);
  }

  /** Links an already published layer to a flight, to be able to compare them. */
  linkLayer(projectId: number, flightId: number, slug: string): Observable<void> {
    return this.http.put<void>(
      `${this.base(projectId)}/${flightId}/layers/${encodeURIComponent(slug)}`, {});
  }
}
