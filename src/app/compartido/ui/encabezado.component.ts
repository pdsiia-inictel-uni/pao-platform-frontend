import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { IconoComponent } from './icono.component';

/**
 * Barra superior, con la identidad institucional: los logotipos de la UNI y del
 * INICTEL-UNI y el nombre del geoportal.
 *
 * <p>Comparada con la de la guía, aquí no hay avatar, ni menú de usuario, ni
 * cambio de contraseña, ni cierre de sesión: sin autenticación, ese bloque
 * completo desaparece en lugar de quedarse deshabilitado. Solo navegación.
 *
 * <p>Los logotipos llevan `alt` vacío: el enlace ya se nombra con el texto de al
 * lado, y repetir las instituciones haría que un lector de pantalla lo leyera dos
 * veces.
 */
@Component({
  selector: 'app-encabezado',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="encabezado">
      <a class="marca" routerLink="/inicio">
        <img class="marca__logos" src="assets/img/foother.png" alt="" width="339" height="204" />
        <span class="marca__texto">
          <strong>Geoportal INICTEL-UNI</strong>
          <small>Análisis de aguajales</small>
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
      gap: 12px;
      color: var(--ink);
      min-width: 0;
    }

    .marca__logos {
      flex-shrink: 0;
      width: auto;
      height: 44px;
    }

    .marca__texto {
      display: flex;
      flex-direction: column;
      line-height: 1.15;
      min-width: 0;
      padding-left: 12px;
      border-left: 1px solid var(--border);
    }

    .marca__texto strong {
      font-size: 15px;
      white-space: nowrap;
    }

    .marca__texto small {
      font-size: 11.5px;
      color: var(--muted);
      white-space: nowrap;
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
      .encabezado { padding: 0 12px; }
      .marca { gap: 10px; }
      .marca__logos { height: 36px; }
      .marca__texto { padding-left: 10px; }
      .marca__texto strong { font-size: 13.5px; }
      .nav__enlace span { display: none; }
      .nav__enlace { padding: 10px; }
      .marca__texto small { display: none; }
    }

    /* Muy estrecho: solo los logotipos; el nombre ya lo dicen ellos. */
    @media (max-width: 380px) {
      .marca__texto { display: none; }
    }
  `,
})
export class EncabezadoComponent {}
