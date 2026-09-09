import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { CapaDetalle, CapaResumen } from '../domain/capa-raster.model';

/**
 * Acceso al catálogo de capas.
 *
 * <p>Separado de {@link PixelApi} a propósito (ISP): el catálogo es una lectura
 * cacheable y esporádica; la consulta de píxel es interactiva y no cacheable.
 * Tienen ritmos y modos de fallo distintos.
 */
@Injectable({ providedIn: 'root' })
export class CapasApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/capas`;

  listar(): Observable<CapaResumen[]> {
    return this.http.get<CapaResumen[]>(this.base);
  }

  detalle(slug: string): Observable<CapaDetalle> {
    return this.http.get<CapaDetalle>(`${this.base}/${encodeURIComponent(slug)}`);
  }
}
