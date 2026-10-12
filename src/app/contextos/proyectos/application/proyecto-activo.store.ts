import { Injectable, computed, signal } from '@angular/core';

import { Proyecto } from '../domain/proyecto.model';

/** Dónde se recuerda el proyecto entre recargas. */
const CLAVE = 'aguajales.proyectoActivo';

/**
 * El proyecto que se está mirando. **Uno y solo uno.**
 *
 * <p><strong>La exclusividad es la razón de que esto exista.</strong> No es una
 * limitación de la interfaz: es lo que impide que dos campañas se mezclen en el
 * mapa. Dos vuelos de zonas distintas pintados a la vez producen una nube de
 * puntos en la que no se distingue de cuál es cada marca, y —peor— el chat
 * respondería «46 imágenes fallaron» sin que quede claro de qué proyecto.
 *
 * <p>Una respuesta correcta sobre el proyecto equivocado es indistinguible de
 * una respuesta correcta. Por eso activar uno DESACTIVA el anterior, sin
 * excepción y sin modo «comparar»: la comparación entre campañas es una
 * pregunta al chat, no dos capas encimadas.
 *
 * <p>Un `signal` y no un simple campo porque media docena de componentes
 * dependen de él: el selector, la zona de carga, la capa del mapa y el chat.
 * Con una señal, activar un proyecto los reajusta todos sin que ninguno tenga
 * que enterarse de los demás.
 */
@Injectable({ providedIn: 'root' })
export class ProyectoActivoStore {

  private readonly _proyecto = signal<Proyecto | null>(null);

  /** El proyecto activo, o `null` si aún no se ha elegido ninguno. */
  readonly proyecto = this._proyecto.asReadonly();

  readonly id = computed(() => this._proyecto()?.id ?? null);
  readonly hayProyecto = computed(() => this._proyecto() !== null);

  /**
   * Identificador recordado de la sesión anterior.
   *
   * <p>Se guarda el ID y no el proyecto entero: sus conteos cambian cada vez
   * que se sube algo, y restaurar una copia vieja mostraría «0 vuelos» sobre un
   * proyecto que ya tiene tres. Quien lo restaura vuelve a pedirlo al servidor.
   */
  idRecordado(): number | null {
    try {
      const guardado = localStorage.getItem(CLAVE);
      const id = guardado === null ? NaN : Number(guardado);
      return Number.isInteger(id) && id > 0 ? id : null;
    } catch {
      // Modo privado, almacenamiento bloqueado: se empieza sin proyecto.
      return null;
    }
  }

  /** Activar uno desactiva el anterior. No hay forma de tener dos. */
  activar(proyecto: Proyecto): void {
    this._proyecto.set(proyecto);
    this.recordar(String(proyecto.id));
  }

  /** Refresca los datos del activo sin cambiar de proyecto. */
  refrescar(proyecto: Proyecto): void {
    if (this._proyecto()?.id === proyecto.id) {
      this._proyecto.set(proyecto);
    }
  }

  desactivar(): void {
    this._proyecto.set(null);
    this.recordar(null);
  }

  private recordar(valor: string | null): void {
    try {
      if (valor === null) {
        localStorage.removeItem(CLAVE);
      } else {
        localStorage.setItem(CLAVE, valor);
      }
    } catch {
      // No poder recordar la elección no impide trabajar con ella.
    }
  }
}
