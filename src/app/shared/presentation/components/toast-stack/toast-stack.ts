import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { ToastStore } from '../../../application/toast.store';

/** Notifications. Without icons: they must also be readable when the server is down. */
@Component({
  selector: 'app-toast-stack',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stack" role="region" [attr.aria-label]="'toasts.region' | translate">
      @for (toast of store.toasts(); track toast.id) {
        <div class="toast" [class]="'toast--' + toast.kind"
             [attr.role]="toast.kind === 'error' || toast.kind === 'warning' ? 'alert' : 'status'">
          <span class="message">{{ toast.message }}</span>
          <button type="button" class="close" (click)="store.close(toast.id)">
            {{ 'toasts.close' | translate }}
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    /* Under the header: the bottom of the map belongs to the coordinates and the chat. */
    .stack {
      position: fixed;
      top: 76px;
      left: 50%;
      z-index: 2000;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      width: max-content;
      max-width: min(520px, calc(100vw - 24px));
      transform: translateX(-50%);
      pointer-events: none;
    }

    .toast {
      display: flex;
      align-items: center;
      gap: 20px;
      padding: 9px 8px 9px 16px;
      color: #fff;
      background: var(--gris-900);
      border-radius: var(--radio-sm);
      box-shadow: var(--shadow-md);
      pointer-events: auto;
      animation: enter 0.15s ease-out;
    }

    .toast--success { background: var(--verde); }
    .toast--warning { background: var(--ambar); }
    .toast--error { background: var(--rojo); }

    .message { font-size: var(--texto-sm); line-height: 1.45; overflow-wrap: anywhere; }

    .close {
      flex-shrink: 0;
      padding: 4px 8px;
      font: inherit;
      font-size: var(--texto-sm);
      font-weight: var(--peso-seminegrita);
      color: inherit;
      background: none;
      border: 0;
      border-radius: var(--radio-sm);
      cursor: pointer;
    }

    .close:hover { background: rgba(255, 255, 255, 0.16); }
    .close:focus-visible { outline: 2px solid #fff; outline-offset: -2px; }

    @keyframes enter { from { opacity: 0; transform: translateY(-6px); } }

    @media (prefers-reduced-motion: reduce) { .toast { animation: none; } }
  `,
})
export class ToastStack {
  protected readonly store = inject(ToastStore);
}
