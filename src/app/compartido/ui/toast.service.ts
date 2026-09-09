import { Injectable, signal } from '@angular/core';

export type ToastTipo = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: number;
  tipo: ToastTipo;
  mensaje: string;
}

/**
 * Notificaciones visuales globales (sustituye a `alert()`).
 *
 * <p>Reutilizado del proyecto guía prácticamente sin cambios: ya usa señales y,
 * sobre todo, `mensajeDeError()` está acoplado al formato de error del
 * `GlobalExceptionHandler` del backend —{@code {message, details[]}}— que
 * también se ha conservado. Reutilizar el contrato de error permitió reutilizar
 * su tratamiento.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private seq = 0;
  readonly toasts = signal<Toast[]>([]);

  success(mensaje: string): void {
    this.push('success', mensaje);
  }

  info(mensaje: string): void {
    this.push('info', mensaje);
  }

  warning(mensaje: string): void {
    this.push('warning', mensaje, 5000);
  }

  error(mensaje: string): void {
    this.push('error', mensaje, 6500);
  }

  /** Extrae un mensaje legible del formato de error del backend. */
  mensajeDeError(err: unknown, porDefecto: string): string {
    const e = err as { status?: number; error?: { message?: string; details?: string[] } | string };

    if (e?.status === 0) {
      return 'No se pudo conectar con el servidor';
    }

    const cuerpo = e?.error;
    if (cuerpo && typeof cuerpo === 'object') {
      if (Array.isArray(cuerpo.details) && cuerpo.details.length > 0) {
        return cuerpo.details.join(' · ');
      }
      if (cuerpo.message) {
        return cuerpo.message;
      }
    }
    if (typeof cuerpo === 'string' && cuerpo.length > 0) {
      return cuerpo;
    }
    return porDefecto;
  }

  cerrar(id: number): void {
    this.toasts.update((lista) => lista.filter((t) => t.id !== id));
  }

  private push(tipo: ToastTipo, mensaje: string, duracionMs = 4000): void {
    const id = ++this.seq;
    this.toasts.update((lista) => [...lista, { id, tipo, mensaje }]);
    setTimeout(() => this.cerrar(id), duracionMs);
  }
}
