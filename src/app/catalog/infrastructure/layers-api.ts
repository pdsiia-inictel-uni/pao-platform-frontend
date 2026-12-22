import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { LayerDetail, LayerSummary } from '../domain/model/raster-layer.entity';

/** Access to the catalog of layers. */
@Injectable({ providedIn: 'root' })
export class LayersApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/layers`;

  getAll(): Observable<LayerSummary[]> {
    return this.http.get<LayerSummary[]>(this.base);
  }

  getBySlug(slug: string): Observable<LayerDetail> {
    return this.http.get<LayerDetail>(`${this.base}/${encodeURIComponent(slug)}`);
  }
}
