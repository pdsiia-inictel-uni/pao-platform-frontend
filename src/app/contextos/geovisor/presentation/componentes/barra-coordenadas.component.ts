import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { formatearGrados, formatearMetros } from '../../../../compartido/geo/utm.util';
import { CoordenadaUtmCalculada } from '../../../../compartido/geo/utm.util';
import { IconoComponent } from '../../../../compartido/ui/icono.component';

export interface LecturaCursor {
  readonly lon: number;
  readonly lat: number;
  readonly utm: CoordenadaUtmCalculada;
}

/**
 * Lectura de coordenadas bajo el puntero, en WGS84 y UTM.
 *
 * <p>Se calcula en el cliente con el mismo algoritmo que usa el backend para la
 * Muestra de Píxel (`core/geo/utm.util.ts`), de modo que el valor que se ve
 * moviendo el ratón coincide exactamente con el que devuelve la consulta al
 * hacer clic.
 */
@Component({
  selector: 'app-barra-coordenadas',
  standalone: true,
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (lectura(); as l) {
      <div class="barra" role="status" aria-live="off">
        <app-icono nombre="my_location" />
        <span class="par">
          <span class="clave">Lon/Lat</span>
          <span class="valor">{{ grados(l.lon) }}, {{ grados(l.lat) }}</span>
        </span>
        <span class="separador" aria-hidden="true"></span>
        <span class="par">
          <span class="clave">UTM {{ l.utm.designacion }}</span>
          <span class="valor">{{ metros(l.utm.este) }} E · {{ metros(l.utm.norte) }} N</span>
        </span>
      </div>
    }
  `,
  styles: `
    .barra {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 12px;
      background: rgba(255, 255, 255, 0.94);
      border: 1px solid var(--border);
      border-radius: var(--radius-full);
      box-shadow: var(--shadow-md);
      font-size: 11.5px;
      white-space: nowrap;
    }

    app-icono { font-size: 16px; color: var(--pri); }

    .par { display: flex; align-items: baseline; gap: 6px; }

    .clave {
      font-weight: 700;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.04em;
      font-size: 10px;
    }

    .valor {
      font-family: var(--mono);
      color: var(--ink);
    }

    .separador {
      width: 1px;
      height: 14px;
      background: var(--border);
    }

    /* En pantallas estrechas la barra ocuparía todo el ancho: se deja solo
       lon/lat, que es la lectura que casi siempre se necesita. */
    @media (max-width: 720px) {
      .separador, .par:last-child { display: none; }
    }
  `,
})
export class BarraCoordenadasComponent {
  readonly lectura = input<LecturaCursor | null>(null);

  protected readonly grados = formatearGrados;
  protected readonly metros = formatearMetros;
}
