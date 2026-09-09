import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Indicador de espera. CSS puro: sin imágenes ni animaciones por JavaScript. */
@Component({
  selector: 'app-cargando',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="envoltorio" role="status" [attr.aria-label]="mensaje()">
      <span class="rueda"></span>
      @if (mensaje()) {
        <span class="texto">{{ mensaje() }}</span>
      }
    </div>
  `,
  styles: `
    .envoltorio {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 16px;
      color: var(--muted);
      font-size: 13px;
    }

    .rueda {
      width: 18px;
      height: 18px;
      border: 2px solid var(--border);
      border-top-color: var(--pri);
      border-radius: 50%;
      animation: giro 0.7s linear infinite;
    }

    @keyframes giro {
      to { transform: rotate(360deg); }
    }

    /* Respeta la preferencia del sistema de reducir animaciones. */
    @media (prefers-reduced-motion: reduce) {
      .rueda { animation-duration: 2.5s; }
    }
  `,
})
export class CargandoComponent {
  readonly mensaje = input<string>('Cargando…');
}
