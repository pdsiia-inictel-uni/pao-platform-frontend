import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { DetalleReporte, Validacion, Vuelo } from '../domain/vuelo.model';

/**
 * Resultados de vuelo, a través del backend.
 *
 * <p>El backend (monolito FastAPI) es el único punto público: extrae el PDF,
 * guarda sus datos y los sirve bajo `/api/v1/...`, siempre comprobando que el
 * vuelo pertenece al proyecto de la ruta.
 *
 * <p>El GeoJSON no se pide aquí: lo carga OpenLayers por su cuenta desde
 * {@link urlResultados}, con su propio `VectorSource`. Traerlo por `HttpClient`
 * para volver a entregárselo obligaría a mantener en memoria dos copias de las
 * 200 geometrías y a reimplementar el parseo que `ol/format/GeoJSON` ya hace.
 */
@Injectable({ providedIn: 'root' })
export class ReportesApi {
  private readonly http = inject(HttpClient);

  private base(proyectoId: number): string {
    return `${environment.apiUrl}/proyectos/${proyectoId}/vuelos`;
  }

  listarVuelos(proyectoId: number): Observable<Vuelo[]> {
    return this.http.get<Vuelo[]>(this.base(proyectoId));
  }

  /** URL que consume directamente el `VectorSource` de OpenLayers. */
  urlResultados(proyectoId: number, vueloId: number): string {
    return `${this.base(proyectoId)}/${vueloId}/resultados-imagen.geojson`;
  }

  estadoReporte(proyectoId: number, vueloId: number): Observable<DetalleReporte> {
    return this.http.get<DetalleReporte>(`${this.base(proyectoId)}/${vueloId}/reporte/estado`);
  }

  /**
   * ¿La ortofoto publicada para este vuelo es la que el reporte describe? (§11.2)
   *
   * <p>El backend es quien puede responder: tiene a la vez los archivos que
   * declara el reporte y las ortofotos publicadas del vuelo.
   */
  validacion(proyectoId: number, vueloId: number): Observable<Validacion> {
    return this.http.get<Validacion>(`${this.base(proyectoId)}/${vueloId}/validacion`);
  }

  /** Asocia una ortofoto ya publicada a un vuelo, para poder contrastarlas. */
  asociarOrtofoto(proyectoId: number, vueloId: number, slug: string): Observable<void> {
    return this.http.put<void>(
      `${this.base(proyectoId)}/${vueloId}/ortofotos/${encodeURIComponent(slug)}`, {});
  }
}
