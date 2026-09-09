import { Injectable, signal } from '@angular/core';

import { IdMapaBase, MAPA_BASE_POR_DEFECTO, definicionDe } from '../infrastructure/mapas-base.config';

const CLAVE_MAPA_BASE = 'geoportal.mapaBase';

/**
 * Preferencias de visualización que sobreviven a la navegación.
 *
 * <p><strong>sessionStorage y no localStorage.</strong> El requisito es que la
 * elección persista «durante la sesión». Con `localStorage` persistiría también
 * entre sesiones, y eso tiene un efecto indeseable en un equipo compartido —el
 * caso normal en un laboratorio—: quien abre el visor se encuentra el fondo que
 * dejó otra persona y no entiende por qué. `sessionStorage` se limita a la
 * pestaña, que es exactamente el alcance pedido.
 *
 * <p>Todo acceso va envuelto en try/catch: en modo privado de Safari, o con las
 * cookies de terceros bloqueadas, el mero hecho de LEER `sessionStorage` lanza.
 * Una preferencia de interfaz no puede impedir que el visor arranque, así que el
 * fallo degrada a los valores por defecto en lugar de propagarse.
 *
 * <p>Aquí ya no se guarda ninguna opacidad. La ortofoto se dibuja siempre opaca
 * y no hay control que lo cambie: ver {@code crearCapaRaster}.
 */
@Injectable({ providedIn: 'root' })
export class PreferenciasVisorStore {

  private readonly _mapaBase = signal<IdMapaBase>(this.leerMapaBase());

  readonly mapaBase = this._mapaBase.asReadonly();

  fijarMapaBase(id: IdMapaBase): void {
    this._mapaBase.set(id);
    this.guardar(CLAVE_MAPA_BASE, id);
  }

  private leerMapaBase(): IdMapaBase {
    // definicionDe() resuelve cualquier valor desconocido al por defecto, así
    // que un sessionStorage manipulado a mano —o dejado por una versión anterior
    // con otros identificadores de mapa base— no puede dejar el visor sin fondo.
    return definicionDe(this.leer(CLAVE_MAPA_BASE)).id;
  }

  private leer(clave: string): string | null {
    try {
      return sessionStorage.getItem(clave);
    } catch {
      return null;
    }
  }

  private guardar(clave: string, valor: string): void {
    try {
      sessionStorage.setItem(clave, valor);
    } catch {
      // Sin almacenamiento la preferencia solo dura lo que dure la vista. Es una
      // degradación aceptable y silenciosa: avisar de esto al usuario sería ruido.
    }
  }
}

export { MAPA_BASE_POR_DEFECTO };
