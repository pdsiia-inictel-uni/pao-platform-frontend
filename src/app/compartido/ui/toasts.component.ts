import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { ToastService, ToastTipo } from './toast.service';
import { IconoComponent } from './icono.component';

/**
 * Pila de notificaciones. Adaptado del componente equivalente de la guía.
 *
 * <p>El cierre se enlaza con `(click)`, nunca con un atributo `onclick`: la CSP
 * de producción (`script-src 'self'`) bloquearía el segundo, y el build lo
 * rechazaría antes con `check-csp.mjs`.
 */
@Component({
  selector: 'app-toasts',
  standalone: true,
  imports: [IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pila" role="region" aria-label="Notificaciones">
      @for (toast of toastService.toasts(); track toast.id) {
        <div class="toast" [class]="'toast--' + toast.tipo" role="alert">
          <app-icono [nombre]="icono(toast.tipo)" />
          <span class="mensaje">{{ toast.mensaje }}</span>
          <button
            type="button"
            class="cerrar"
            aria-label="Cerrar notificación"
            (click)="toastService.cerrar(toast.id)"
          >
            <app-icono nombre="close" />
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .pila {
      position: fixed;
      right: 16px;
      bottom: 16px;
      z-index: 2000;
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-width: min(380px, calc(100vw - 32px));
      pointer-events: none;
    }

    .toast {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 12px 14px;
      border-radius: var(--radius-md);
      border-left: 4px solid;
      background: var(--card);
      box-shadow: var(--shadow-lg);
      pointer-events: auto;
      animation: entrar 0.2s ease;
    }

    @keyframes entrar {
      from { opacity: 0; transform: translateY(8px); }
      to   { opacity: 1; transform: translateY(0); }
    }

    @media (prefers-reduced-motion: reduce) {
      .toast { animation: none; }
    }

    .toast app-icono { font-size: 20px; }

    .toast--success { border-left-color: var(--success); color: var(--success); }
    .toast--error   { border-left-color: var(--danger);  color: var(--danger); }
    .toast--warning { border-left-color: var(--warning); color: var(--warning); }
    .toast--info    { border-left-color: var(--pri);     color: var(--pri); }

    .mensaje {
      flex: 1;
      font-size: 13.5px;
      line-height: 1.45;
      color: var(--ink);
    }

    .cerrar {
      display: inline-flex;
      padding: 2px;
      border: none;
      background: transparent;
      color: var(--subtle);
      cursor: pointer;
      border-radius: 4px;
      font-size: 18px;
    }

    .cerrar:hover { color: var(--ink); background: var(--bg-alt); }
  `,
})
export class ToastsComponent {
  protected readonly toastService = inject(ToastService);

  protected icono(tipo: ToastTipo): string {
    switch (tipo) {
      case 'success': return 'check_circle';
      case 'error':   return 'error_outline';
      case 'warning': return 'warning_amber';
      default:        return 'info';
    }
  }
}
