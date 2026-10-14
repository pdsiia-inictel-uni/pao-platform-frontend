import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { ToastKind, ToastStore } from '../../../application/toast.store';
import { Icon } from '../icon/icon';

/**
 * Stack of notifications.
 *
 * <p>Closing is bound with `(click)`, never with an `onclick` attribute: the
 * production CSP (`script-src 'self'`) would block the latter, and the build
 * would reject it earlier with `check-csp.mjs`.
 */
@Component({
  selector: 'app-toast-stack',
  imports: [Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stack" role="region" [attr.aria-label]="'toasts.region' | translate">
      @for (toast of store.toasts(); track toast.id) {
        <div class="toast" [class]="'toast--' + toast.kind" role="alert">
          <app-icon [name]="icon(toast.kind)" />
          <span class="message">{{ toast.message }}</span>
          <button
            type="button"
            class="close"
            [attr.aria-label]="'toasts.close' | translate"
            (click)="store.close(toast.id)"
          >
            <app-icon name="close" />
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .stack {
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
      animation: enter 0.2s ease;
    }

    @keyframes enter {
      from { opacity: 0; transform: translateY(8px); }
      to   { opacity: 1; transform: translateY(0); }
    }

    @media (prefers-reduced-motion: reduce) {
      .toast { animation: none; }
    }

    .toast app-icon { font-size: 20px; }

    .toast--success { border-left-color: var(--success); color: var(--success); }
    .toast--error   { border-left-color: var(--danger);  color: var(--danger); }
    .toast--warning { border-left-color: var(--warning); color: var(--warning); }
    .toast--info    { border-left-color: var(--pri);     color: var(--pri); }

    .message {
      flex: 1;
      font-size: 13.5px;
      line-height: 1.45;
      color: var(--ink);
    }

    .close {
      display: inline-flex;
      padding: 2px;
      border: none;
      background: transparent;
      color: var(--subtle);
      cursor: pointer;
      border-radius: 4px;
      font-size: 18px;
    }

    .close:hover { color: var(--ink); background: var(--bg-alt); }
  `,
})
export class ToastStack {
  protected readonly store = inject(ToastStore);

  protected icon(kind: ToastKind): string {
    switch (kind) {
      case 'success': return 'check_circle';
      case 'error':   return 'error_outline';
      case 'warning': return 'warning_amber';
      default:        return 'info';
    }
  }
}
