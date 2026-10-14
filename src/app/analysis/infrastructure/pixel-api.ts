import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { PixelSample } from '../domain/model/pixel-sample.entity';

/**
 * Pixel query against the backend.
 *
 * <p>The client never talks to GeoServer for this: it sends a slug and some
 * coordinates, and the backend resolves the layer against its catalog. Besides
 * the security, the answer arrives with the composed colour and the UTM
 * coordinate computed by the server — the viewer does not reinterpret the raw
 * output of GeoServer.
 */
@Injectable({ providedIn: 'root' })
export class PixelApi {
  private readonly http = inject(HttpClient);

  getSample(slug: string, lon: number, lat: number): Observable<PixelSample> {
    const params = new HttpParams()
      .set('lon', lon.toString())
      .set('lat', lat.toString());

    return this.http.get<PixelSample>(
      `${environment.apiUrl}/layers/${encodeURIComponent(slug)}/pixel`,
      { params },
    );
  }
}
