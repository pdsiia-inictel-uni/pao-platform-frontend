import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Flight, ReportDetail, Validation } from '../domain/model/flight.entity';

/**
 * Flight results, through the backend.
 *
 * <p>The backend is the only public point: it extracts the PDF, keeps its data
 * and serves it under `/api/v1/...`, always checking that the flight belongs to
 * the project of the route.
 *
 * <p>The GeoJSON is not requested here: OpenLayers loads it by itself from
 * {@link resultsUrl}, with its own `VectorSource`. Bringing it through
 * `HttpClient` to hand it over again would keep two copies of the 200 geometries
 * in memory and reimplement the parsing `ol/format/GeoJSON` already does.
 */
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

  getReportStatus(projectId: number, flightId: number): Observable<ReportDetail> {
    return this.http.get<ReportDetail>(`${this.base(projectId)}/${flightId}/report/status`);
  }

  /**
   * Is the layer published for this flight the one the report describes?
   *
   * <p>The backend is the one that can answer: it has both the files the report
   * declares and the published layers of the flight.
   */
  getValidation(projectId: number, flightId: number): Observable<Validation> {
    return this.http.get<Validation>(`${this.base(projectId)}/${flightId}/validation`);
  }

  /** Links an already published layer to a flight, to be able to compare them. */
  linkLayer(projectId: number, flightId: number, slug: string): Observable<void> {
    return this.http.put<void>(
      `${this.base(projectId)}/${flightId}/layers/${encodeURIComponent(slug)}`, {});
  }
}
