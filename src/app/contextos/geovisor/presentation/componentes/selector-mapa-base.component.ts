import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  DefinicionMapaBase,
  IdMapaBase,
  MAPAS_BASE,
  atribucionDe,
  definicionDe,
} from '../../infrastructure/mapas-base.config';
import { IconoComponent } from '../../../../compartido/ui/icono.component';

/**
 * Selector desplegable de mapa base.
 *
 * <p><strong>Desplegable y no una lista siempre visible.</strong> Cuatro opciones
 * con miniatura y descripción ocuparían buena parte del panel lateral de forma
 * permanente para una decisión que se toma una vez por sesión. Plegado ocupa una
 * fila y muestra cuál está activo, que es lo único que hace falta saber el 99 %
 * del tiempo.
 *
 * <p><strong>Las miniaturas son gradientes CSS.</strong> Deliberado: una captura
 * de cada proveedor sería un recurso remoto o un binario más en el repositorio,
 * y `scripts/check-csp.mjs` rechaza cualquier `url(https://…)` en las hojas de
 * estilo. Así la vista previa funciona igual en una red aislada.
 *
 * <p>No conoce ninguna capa: itera sobre `MAPAS_BASE`. Añadir un fondo es
 * editar la configuración, sin tocar este archivo.
 */
@Component({
  selector: 'app-selector-mapa-base',
  standalone: true,
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="selector">
      <button
        type="button"
        class="disparador"
        [attr.aria-expanded]="abierto()"
        aria-haspopup="listbox"
        [attr.aria-label]="'Mapa base: ' + actual().nombre + '. Pulse para cambiar'"
        (click)="alternar()"
      >
        <span class="miniatura" [style.background]="actual().muestra" aria-hidden="true"></span>
        <span class="disparador__texto">
          <span class="disparador__clave">Mapa base</span>
          <span class="disparador__valor">{{ actual().nombre }}</span>
        </span>
        <app-icono [nombre]="abierto() ? 'chevron_left' : 'chevron_right'" />
      </button>

      @if (abierto()) {
        <ul class="opciones" role="listbox" aria-label="Mapas base disponibles">
          @for (mapa of mapas; track mapa.id) {
            <li role="none">
              <button
                type="button"
                class="opcion"
                role="option"
                [class.opcion--activa]="mapa.id === seleccionado()"
                [attr.aria-selected]="mapa.id === seleccionado()"
                [title]="mapa.descripcion"
                (click)="elegir(mapa.id)"
              >
                <span class="miniatura" [style.background]="mapa.muestra" aria-hidden="true">
                  <app-icono [nombre]="mapa.icono" />
                </span>
                <span class="opcion__texto">
                  <span class="opcion__nombre">{{ mapa.nombre }}</span>
                  <span class="opcion__descripcion">{{ mapa.descripcion }}</span>
                </span>
              </button>
            </li>
          }
        </ul>

        <!--
          El crédito del proveedor activo, además del que OpenLayers pinta en el
          mapa. No es adorno: OSM (ODbL) y CARTO lo exigen, y Esri lo pide en sus
          términos de uso. En el híbrido sale de tres capas a la vez, y por eso
          lo compone atribucionDe() en lugar de leerse de un solo campo.
        -->
        @if (atribucion(); as credito) {
          <p class="atribucion">{{ credito }}</p>
        }
      }
    </div>
  `,
  styleUrl: './selector-mapa-base.component.scss',
})
export class SelectorMapaBaseComponent {

  private readonly anfitrion = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly seleccionado = input.required<IdMapaBase>();
  readonly seleccionCambiada = output<IdMapaBase>();

  protected readonly mapas: readonly DefinicionMapaBase[] = MAPAS_BASE;
  protected readonly abierto = signal(false);

  protected readonly actual = computed(() => definicionDe(this.seleccionado()));
  protected readonly atribucion = computed(() => atribucionDe(this.actual()));

  protected alternar(): void {
    this.abierto.update((v) => !v);
  }

  protected elegir(id: IdMapaBase): void {
    this.seleccionCambiada.emit(id);
    this.abierto.set(false);
  }

  /** Un clic fuera cierra el desplegable, como cualquier menú del sistema. */
  @HostListener('document:pointerdown', ['$event'])
  protected alPulsarFuera(evento: PointerEvent): void {
    if (this.abierto() && !this.anfitrion.nativeElement.contains(evento.target as Node)) {
      this.abierto.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  protected alPulsarEscape(): void {
    this.abierto.set(false);
  }
}
