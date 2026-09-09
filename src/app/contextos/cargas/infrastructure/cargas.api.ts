import { HttpClient, HttpEvent, HttpEventType, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { CargaAceptada, ProgresoCarga, RestriccionesDeCarga } from '../domain/carga.model';

/**
 * Carga de ortofotos (fase 5).
 *
 * <p>Servicio propio, separado de {@link CapasApi} y de {@link PixelApi} por el
 * mismo criterio (ISP) que ya separaba a esos dos: el catálogo es una lectura
 * cacheable, la consulta de píxel es interactiva, y la subida es una escritura
 * larga, con progreso y con modos de fallo que no se parecen a los de ninguna de
 * las otras.
 */
@Injectable({ providedIn: 'root' })
export class CargasApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/cargas`;

  restricciones(): Observable<RestriccionesDeCarga> {
    return this.http.get<RestriccionesDeCarga>(`${this.base}/restricciones`);
  }

  /**
   * Sube el archivo informando del progreso real de transferencia.
   *
   * <p>`reportProgress: true` con `observe: 'events'` es lo que convierte la
   * barra en una medida y no en una animación: cada `UploadProgress` trae los
   * bytes efectivamente enviados.
   *
   * <p>Detalle que importa para la experiencia: al llegar al 100 % la subida ha
   * terminado, pero la petición **no**. Después el servidor todavía valida el
   * archivo y lo ingiere en GeoServer, lo que en un archivo grande lleva
   * bastante más que la propia transferencia. Sin distinguir esos dos momentos,
   * la barra se queda clavada en 100 % y parece que la aplicación se ha colgado.
   */
  subir(archivo: File): Observable<ProgresoCarga> {
    const cuerpo = new FormData();
    cuerpo.append('archivo', archivo, archivo.name);

    return this.http
      .post<CargaAceptada>(this.base, cuerpo, {
        reportProgress: true,
        observe: 'events',
      })
      .pipe(map((evento) => this.aProgreso(evento)));
  }

  /**
   * Elimina una carga propia.
   *
   * <p>El token va en una cabecera y no en la URL: las rutas se registran en los
   * logs de acceso del proxy y en el historial del navegador, y este valor es
   * una credencial.
   */
  eliminar(slug: string, tokenBorrado: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${encodeURIComponent(slug)}`, {
      headers: new HttpHeaders({ 'X-Token-Carga': tokenBorrado }),
    });
  }

  private aProgreso(evento: HttpEvent<CargaAceptada>): ProgresoCarga {
    switch (evento.type) {
      case HttpEventType.UploadProgress: {
        // `total` puede faltar si el navegador no conoce el tamaño; en ese caso
        // no se inventa un porcentaje.
        const porcentaje = evento.total
          ? Math.round((100 * evento.loaded) / evento.total)
          : 0;

        return porcentaje >= 100
          ? { porcentaje: 100, estado: 'Validando y publicando la ortofoto…' }
          : { porcentaje, estado: `Subiendo archivo… ${porcentaje}%` };
      }

      case HttpEventType.Response:
        return {
          porcentaje: 100,
          estado: 'Ortofoto lista.',
          resultado: evento.body ?? undefined,
        };

      default:
        return { porcentaje: 0, estado: 'Preparando la carga…' };
    }
  }
}
