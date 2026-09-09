import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { IconoComponent } from './icono.component';

/**
 * Barra superior.
 *
 * <p>Comparada con la de la guía, aquí no hay avatar, ni menú de usuario, ni
 * cambio de contraseña, ni cierre de sesión: sin autenticación, ese bloque
 * completo desaparece en lugar de quedarse deshabilitado. Solo navegación.
 */
@Component({
  selector: 'app-encabezado',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="encabezado">
      <a class="marca" routerLink="/inicio">
        <img src="assets/img/logoinictel.png" alt="" width="34" height="34" />
        <span class="marca__texto">
          <strong>Geoportal de Aguajales</strong>
          <small>INICTEL-UNI</small>
        </span>
      </a>

      <nav class="nav" aria-label="Navegación principal">
        <a routerLink="/inicio" routerLinkActive="nav__enlace--activo" class="nav__enlace">
          <app-icono nombre="home" />
          <span>Inicio</span>
        </a>
        <a routerLink="/visor" routerLinkActive="nav__enlace--activo" class="nav__enlace">
          <app-icono nombre="map" />
          <span>Visor</span>
        </a>
      </nav>
    </header>
  `,
  styles: `
    .encabezado {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      height: var(--header-h);
      padding: 0 18px;
      background: var(--card);
      border-bottom: 1px solid var(--border);
      box-shadow: var(--shadow-xs);
      position: relative;
      z-index: 10;
    }

    .marca {
      display: flex;
      align-items: center;
      gap: 10px;
      color: var(--ink);
      min-width: 0;
    }

    .marca img { border-radius: 6px; flex-shrink: 0; }

    .marca__texto {
      display: flex;
      flex-direction: column;
      line-height: 1.15;
      min-width: 0;
    }

    .marca__texto strong { font-size: 14.5px; }

    .marca__texto small {
      font-size: 11px;
      color: var(--muted);
      letter-spacing: 0.03em;
    }

    .nav { display: flex; gap: 4px; }

    .nav__enlace {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 8px 13px;
      border-radius: var(--radius-sm);
      font-size: 14px;
      font-weight: 600;
      color: var(--ink-secondary);
      transition: background var(--transition), color var(--transition);
    }

    .nav__enlace app-icono { font-size: 19px; }

    .nav__enlace:hover {
      background: var(--pri-bg);
      color: var(--pri);
    }

    .nav__enlace--activo {
      background: var(--pri);
      color: #fff;
    }

    .nav__enlace--activo:hover { background: var(--pri-dark); color: #fff; }

    @media (max-width: 560px) {
      .marca__texto small { display: none; }
      .nav__enlace span { display: none; }
    }
  `,
})
export class EncabezadoComponent {}
