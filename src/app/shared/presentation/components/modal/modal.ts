import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { Icon } from '../icon/icon';

/** A window, as in the INICTEL-UNI inventory: a title, its content and the actions at the bottom right. */
@Component({
  selector: 'app-modal',
  imports: [Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="modal" [class.modal--wide]="wide()"
            [attr.aria-labelledby]="'modal-title-' + id" (cancel)="onCancel($event)">
      <header class="modal__header">
        <div class="modal__titles">
          <h2 [id]="'modal-title-' + id">{{ title() }}</h2>
          @if (subtitle()) {
            <p class="modal__subtitle">{{ subtitle() }}</p>
          }
        </div>
        <button type="button" class="btn-icon modal__close" (click)="closed.emit()">
          <app-icon name="close" [label]="'common.close' | translate" />
        </button>
      </header>
      <div class="modal__body">
        <ng-content />
      </div>
      <footer class="modal__actions">
        <ng-content select="[actions]" />
      </footer>
    </dialog>
  `,
  styles: `
    .modal {
      width: min(36rem, calc(100vw - 2rem));
      max-height: calc(100dvh - 4rem);
      margin: auto;
      padding: 0;
      color: var(--texto-principal);
      background: var(--blanco);
      border: 0;
      border-radius: var(--radio);
      box-shadow: var(--shadow-lg);
    }

    .modal--wide { width: min(46rem, calc(100vw - 2rem)); }
    .modal::backdrop { background: var(--velo); }

    .modal__header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
      padding: 1rem 1.25rem .25rem;
    }

    .modal__titles { min-width: 0; }
    .modal__header h2 { margin: 0; font-size: var(--texto-lg); overflow-wrap: anywhere; }
    .modal__subtitle { margin: .2rem 0 0; font-size: var(--texto-sm); color: var(--texto-tenue); }
    .modal__close { margin: -.25rem -.5rem 0 0; }
    .modal__body { padding: .75rem 1.25rem 1rem; }

    .modal__actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: .6rem;
      padding: .25rem 1.25rem 1.25rem;
    }

    .modal__actions:empty { display: none; }

    .modal[open] { display: flex; flex-direction: column; overflow: hidden; }
    .modal__header, .modal__actions { flex-shrink: 0; }
    .modal__body { flex: 1 1 auto; min-height: 0; overflow: auto; }

    @media (max-height: 520px) {
      .modal, .modal--wide { max-height: calc(100dvh - 1rem); }
      .modal__header { padding-top: .75rem; }
      .modal__body { padding-top: .5rem; padding-bottom: .5rem; }
      .modal__actions { padding-bottom: .75rem; }
    }

    /* Phone: the window takes the screen, with its header and actions in sight. */
    @media (max-width: 560px) {
      .modal, .modal--wide {
        width: 100vw;
        max-width: 100vw;
        height: 100dvh;
        max-height: 100dvh;
        border-radius: 0;
      }

      .modal__actions { padding-bottom: calc(1.25rem + env(safe-area-inset-bottom)); }
    }
  `,
})
export class Modal {
  private static next = 0;
  protected readonly id = ++Modal.next;

  readonly open = input(false);
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
  readonly wide = input(false);

  /** Escape or the close button: the page treats it as «Cancel». */
  readonly closed = output<void>();

  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (!dialog) {
        return;
      }
      if (this.open() && !dialog.open) {
        dialog.showModal();
      } else if (!this.open() && dialog.open) {
        dialog.close();
      }
    });
  }

  /** Escape: the page decides (it may be busy and not want to close). */
  protected onCancel(event: Event): void {
    event.preventDefault();
    this.closed.emit();
  }
}
