import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { IconoComponent } from './icono.component';

@Component({
  selector: 'app-no-encontrado',
  standalone: true,
  imports: [RouterLink, IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="vacio">
      <app-icono nombre="error_outline" etiqueta="Error" />
      <h1>Página no encontrada</h1>
      <p>La dirección solicitada no existe en este geoportal.</p>
      <a class="btn btn--primario" routerLink="/inicio">Volver al inicio</a>
    </section>
  `,
  styles: `
    .vacio {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 14px;
      min-height: 60vh;
      padding: 40px 20px;
      text-align: center;
    }

    app-icono { font-size: 56px; color: var(--subtle); }

    h1 { font-size: 24px; }

    p { color: var(--muted); }
  `,
})
export class NoEncontradoComponent {}
