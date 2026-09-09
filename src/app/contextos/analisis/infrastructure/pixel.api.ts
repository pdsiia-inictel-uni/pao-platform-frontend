import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { MuestraPixel } from '../domain/muestra-pixel.model';

/**
 * Consulta de Píxel contra el backend.
 *
 * <p>El cliente nunca habla con GeoServer para esto: envía un slug y unas
 * coordenadas, y el backend resuelve la capa contra su catálogo (ADR-07). Aparte
 * de la seguridad, esto significa que la respuesta ya llega con el color
 * compuesto y la coordenada UTM calculados en el servidor — el visor no tiene
 * que reinterpretar la salida cruda de GeoServer, que es justo lo que el
 * enunciado prohibía mostrar.
 */
@Injectable({ providedIn: 'root' })
export class PixelApi {
  private readonly http = inject(HttpClient);

  consultar(slug: string, lon: number, lat: number): Observable<MuestraPixel> {
    const params = new HttpParams()
      .set('lon', lon.toString())
      .set('lat', lat.toString());

    return this.http.get<MuestraPixel>(
      `${environment.apiUrl}/capas/${encodeURIComponent(slug)}/pixel`,
      { params },
    );
  }
}
