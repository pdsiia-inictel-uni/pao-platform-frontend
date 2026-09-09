import { Injectable, computed, signal } from '@angular/core';

import { CargaAceptada, CargaEnSesion } from '../domain/carga.model';

/**
 * Las ortofotos que ha subido quien está usando el navegador (requisito 7).
 *
 * <p><strong>Por qué esta lista vive en el cliente.</strong> No hay
 * autenticación, así que el servidor no puede saber quién subió qué: no tiene
 * ninguna noción de «usuario» con la que agrupar cargas. La relación entre una
 * persona y sus cargas solo existe aquí, en forma de los slugs y tokens que
 * recibió. Es la consecuencia directa de no introducir sesiones, y es
 * deliberada.
 *
 * <p><strong>Por qué `localStorage` y ya no `sessionStorage`.</strong> Antes las
 * cargas caducaban solas a las 24 h, y guardar sus tokens únicamente durante la
 * vida de la pestaña era coherente: el secreto no sobrevivía al recurso que
 * protegía. Al eliminar la caducidad esa premisa se invierte. Una carga dura
 * indefinidamente, de modo que un token perdido al cerrar la pestaña dejaría la
 * ortofoto publicada para siempre y sin nadie capaz de retirarla —ni el propio
 * autor—, porque el servidor solo conserva su hash. Con la caducidad fuera, el
 * token tiene que durar tanto como el recurso: de ahí `localStorage`.
 *
 * <p>Nota de seguridad honesta, con el matiz que trae el cambio: guardar una
 * credencial en el almacenamiento del navegador la expone a cualquier script que
 * llegue a ejecutarse en el origen, y ahora además persiste entre sesiones, así
 * que en un equipo compartido la siguiente persona podría borrar cargas ajenas.
 * Se acepta porque la CSP es estricta (`script-src 'self'`, verificada
 * mecánicamente en el build), porque lo peor que permite el token es borrar una
 * ortofoto —nunca leer ni modificar el catálogo curado— y porque la alternativa
 * es peor: acumular capas indestructibles en GeoServer.
 */
@Injectable({ providedIn: 'root' })
export class CargasSesionStore {

  private static readonly CLAVE = 'geoportal.cargas';

  private readonly _cargas = signal<readonly CargaEnSesion[]>(this.leerDelAlmacen());

  /** Todas las cargas propias conocidas. Sin caducidad, no hay que filtrar. */
  readonly propias = this._cargas.asReadonly();

  readonly hayCargas = computed(() => this._cargas().length > 0);

  agregar(carga: CargaAceptada): void {
    const nueva: CargaEnSesion = {
      capa: carga.capa,
      tokenBorrado: carga.tokenBorrado,
    };
    this.actualizar([...this._cargas(), nueva]);
  }

  quitar(slug: string): void {
    this.actualizar(this._cargas().filter((c) => c.capa.slug !== slug));
  }

  buscar(slug: string): CargaEnSesion | undefined {
    return this._cargas().find((c) => c.capa.slug === slug);
  }

  private actualizar(cargas: readonly CargaEnSesion[]): void {
    this._cargas.set(cargas);
    this.escribirEnElAlmacen(cargas);
  }

  private leerDelAlmacen(): readonly CargaEnSesion[] {
    try {
      const crudo = localStorage.getItem(CargasSesionStore.CLAVE);
      if (!crudo) {
        return [];
      }
      const datos: unknown = JSON.parse(crudo);
      // Se valida la forma antes de confiar: el contenido lo pudo dejar una
      // versión anterior de la aplicación con otro formato —las entradas
      // antiguas traían un campo `expiraEn` que ya no existe— y una excepción
      // aquí dejaría el visor sin arrancar. Las que no encajen se descartan.
      return Array.isArray(datos) ? datos.filter(esCargaEnSesion).map(normalizar) : [];
    } catch {
      return [];
    }
  }

  private escribirEnElAlmacen(cargas: readonly CargaEnSesion[]): void {
    try {
      localStorage.setItem(CargasSesionStore.CLAVE, JSON.stringify(cargas));
    } catch {
      // Cuota llena o almacenamiento deshabilitado (navegación privada en
      // algunos navegadores). La lista sigue funcionando en memoria durante esta
      // visita; solo se pierde al recargar. No es motivo para romper la carga.
    }
  }
}

function esCargaEnSesion(valor: unknown): valor is CargaEnSesion {
  const c = valor as CargaEnSesion;
  return (
    !!c &&
    typeof c === 'object' &&
    typeof c.tokenBorrado === 'string' &&
    !!c.capa &&
    typeof c.capa.slug === 'string' &&
    typeof c.capa.wmsLayer === 'string' &&
    !!c.capa.extension
  );
}

/** Descarta campos de versiones anteriores en lugar de arrastrarlos. */
function normalizar(carga: CargaEnSesion): CargaEnSesion {
  return { capa: carga.capa, tokenBorrado: carga.tokenBorrado };
}
