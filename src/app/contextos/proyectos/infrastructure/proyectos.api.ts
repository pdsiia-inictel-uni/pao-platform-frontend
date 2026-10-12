import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import {
  CargaProyecto,
  CrearProyecto,
  NarrativaProyecto,
  Ortofoto,
  PreviaReporte,
  Proyecto,
  ResumenProyecto,
} from '../domain/proyecto.model';
import { TipoProducto } from '../../catalogo/domain/capa-raster.model';

@Injectable({ providedIn: 'root' })
export class ProyectosApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/proyectos`;

  listar(): Observable<Proyecto[]> {
    return this.http.get<Proyecto[]>(this.base);
  }

  crear(datos: CrearProyecto): Observable<Proyecto> {
    return this.http.post<Proyecto>(this.base, datos);
  }

  /**
   * Ortofotos de ESTE proyecto, desde el servidor.
   *
   * <p>Sustituye a la lista que se guardaba en el navegador. Aquella acumulaba
   * todo lo subido en la sesión sin filtrar por proyecto, se perdía al recargar
   * y no sabía nada de lo que hubiera subido otra persona.
   */
  ortofotos(proyectoId: number): Observable<Ortofoto[]> {
    return this.http.get<Ortofoto[]>(`${this.base}/${proyectoId}/ortofotos`);
  }

  /**
   * Ficha del proyecto: ubicación, capas, superficie y estado del chat.
   *
   * <p>Sale de la base de datos en milisegundos. La versión en prosa se pide
   * aparte porque pasa por el modelo de lenguaje y tarda segundos: si fueran una
   * sola petición, la ficha tardaría lo que tarda el modelo.
   */
  resumen(proyectoId: number): Observable<ResumenProyecto> {
    return this.http.get<ResumenProyecto>(`${this.base}/${proyectoId}/resumen`);
  }

  /** El resumen redactado por el modelo local, con sus cifras y lugares verificados. */
  narrativa(proyectoId: number): Observable<NarrativaProyecto> {
    return this.http.get<NarrativaProyecto>(`${this.base}/${proyectoId}/resumen/narrativa`);
  }

  /**
   * Elimina el proyecto con todo su contenido.
   *
   * <p>Responde con cuerpo y no 204: el usuario acaba de confirmar un borrado y
   * merece saber qué se llevó por delante —cuántas ortofotos se retiraron
   * también de GeoServer—. Un 204 mudo no le daría forma de comprobarlo.
   */
  eliminar(id: number): Observable<{ eliminado: boolean; ortofotosRetiradas: number; mensaje: string }> {
    return this.http.delete<{ eliminado: boolean; ortofotosRetiradas: number; mensaje: string }>(
      `${this.base}/${id}`);
  }

  /**
   * Sube el reporte, la ortofoto, o ambos a la vez.
   *
   * <p>Una sola petición para lo que el usuario vive como un solo gesto: los dos
   * archivos salen de la misma carpeta del software de procesamiento. Por dentro
   * el servidor los trata por separado —que uno falle no invalida el otro—, y
   * eso llega de vuelta en `avisos`.
   *
   * <p>No se envía ningún código de vuelo: viene escrito DENTRO del PDF y el
   * servidor lo lee de ahí. Pedírselo al usuario sería pedirle que transcriba
   * algo que el sistema ya sabe leer.
   */
  cargar(proyectoId: number, reporte: File | null, ortofoto: File | null,
         tipo: TipoProducto = 'ORTOMOSAICO'): Observable<CargaProyecto> {
    const cuerpo = new FormData();
    if (reporte) {
      cuerpo.append('reporte', reporte);
    }
    if (ortofoto) {
      cuerpo.append('ortofoto', ortofoto);
      // Qué representa la capa: el servidor no lo puede deducir del archivo —un
      // GeoTIFF RGB puede ser un ortomosaico o una escena satelital— y de ello
      // dependen tanto lo que se admite como la forma de pintarlo.
      cuerpo.append('tipo', tipo);
    }
    return this.http.post<CargaProyecto>(`${this.base}/${proyectoId}/carga`, cuerpo);
  }

  // ── Vista previa del reporte PDF ─────────────────────────────────────────

  /**
   * Sube el PDF a la zona de espera y devuelve lo que el servidor leyó en él.
   *
   * <p>No registra nada: el usuario revisa las páginas y las cifras y decide.
   * Un PDF sin la plantilla del reporte se rechaza aquí (400) sin conservarse.
   */
  previsualizar(proyectoId: number, reporte: File): Observable<PreviaReporte> {
    const cuerpo = new FormData();
    cuerpo.append('reporte', reporte);
    return this.http.post<PreviaReporte>(`${this.base}/${proyectoId}/reportes/previsualizacion`, cuerpo);
  }

  /** Página N (desde 1) renderizada como PNG por el servidor: cabe en `img-src 'self'`. */
  urlPaginaPrevia(proyectoId: number, token: string, pagina: number): string {
    return `${this.base}/${proyectoId}/reportes/previsualizacion/${encodeURIComponent(token)}/paginas/${pagina}`;
  }

  /** Confirma el PDF revisado: crea el vuelo si hace falta y lanza extracción e indexación. */
  confirmarPrevia(proyectoId: number, token: string): Observable<CargaProyecto> {
    return this.http.post<CargaProyecto>(
      `${this.base}/${proyectoId}/reportes/previsualizacion/${encodeURIComponent(token)}/confirmar`, {});
  }

  /** Descarta la vista previa: el archivo se borra sin dejar rastro. */
  descartarPrevia(proyectoId: number, token: string): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/${proyectoId}/reportes/previsualizacion/${encodeURIComponent(token)}`);
  }
}
