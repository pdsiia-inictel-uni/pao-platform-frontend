import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';

import { CapasApi } from '../../infrastructure/capas.api';
import { CapaDetalle } from '../../domain/capa-raster.model';
import { CargandoComponent } from '../../../../compartido/ui/cargando.component';
import { IconoComponent } from '../../../../compartido/ui/icono.component';

/**
 * Ficha detallada de una Capa Ráster: la «landing para visualizar información
 * detallada» del enunciado.
 *
 * <p>El 404 se trata aquí, en la vista, y no como un aviso flotante: si alguien
 * abre un enlace antiguo, lo que necesita es una página que le explique qué pasó
 * y le ofrezca volver, no una notificación que desaparece a los cinco segundos.
 * Por eso el interceptor deja pasar el 404 sin notificarlo.
 */
@Component({
  selector: 'app-capa-detalle',
  standalone: true,
  imports: [RouterLink, IconoComponent, CargandoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './capa-detalle.component.html',
  styleUrl: './capa-detalle.component.scss',
})
export class CapaDetalleComponent {

  private readonly capasApi = inject(CapasApi);

  /** Parámetro de ruta `/capas/:slug`. */
  readonly slug = input.required<string>();

  protected readonly capa = signal<CapaDetalle | null>(null);
  protected readonly cargando = signal(true);
  protected readonly noEncontrada = signal(false);

  constructor() {
    // Reacciona también si se navega de una ficha a otra sin recrear el
    // componente (el router reutiliza la instancia al cambiar solo el param).
    effect(() => {
      const slug = this.slug();
      this.cargando.set(true);
      this.noEncontrada.set(false);

      this.capasApi.detalle(slug).subscribe({
        next: (capa) => {
          this.capa.set(capa);
          this.cargando.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.capa.set(null);
          this.noEncontrada.set(error.status === 404);
          this.cargando.set(false);
        },
      });
    });
  }

  /** Superficie con separador de millares y cuatro decimales, como el backend. */
  protected hectareas(valor: number): string {
    return valor.toLocaleString('es-PE', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  }

  protected etiquetaBanda(nombre: string): string {
    switch (nombre.toUpperCase()) {
      case 'RED_BAND':   return 'Rojo';
      case 'GREEN_BAND': return 'Verde';
      case 'BLUE_BAND':  return 'Azul';
      case 'ALPHA_BAND': return 'Alfa (opacidad)';
      default:           return nombre;
    }
  }
}
