import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { EncabezadoComponent } from './compartido/ui/encabezado.component';
import { ToastsComponent } from './compartido/ui/toasts.component';

/**
 * Contenedor de la aplicación: barra superior, vista enrutada y pila de avisos.
 *
 * <p>La altura se reparte con `grid` en lugar de calcularse con `calc()`: el
 * visor necesita ocupar exactamente el espacio restante para que OpenLayers
 * dimensione bien su lienzo, y una fila `1fr` lo consigue sin depender de que la
 * altura del encabezado no cambie nunca.
 *
 * <p>Sin pie de página: los logotipos institucionales van en el encabezado, y en
 * el visor cada píxel de alto que no ocupa un pie se le devuelve al mapa.
 */
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, EncabezadoComponent, ToastsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="disposicion">
      <app-encabezado />
      <main class="contenido">
        <router-outlet />
      </main>
    </div>
    <app-toasts />
  `,
  styles: `
    .disposicion {
      display: grid;
      grid-template-rows: auto 1fr;
      height: 100%;
      min-height: 0;
    }

    .contenido {
      min-height: 0;
      overflow: auto;
    }
  `,
})
export class AppComponent {}
