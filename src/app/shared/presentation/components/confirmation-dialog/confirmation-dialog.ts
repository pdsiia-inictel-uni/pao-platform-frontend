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

/**
 * Confirmation dialog for irreversible actions.
 *
 * <p><strong>Native `&lt;dialog&gt;` and not a fixed div.</strong> The native
 * element brings for free what a div forces to reimplement badly: focus stays
 * trapped inside while it is open, Escape closes it, the rest of the page is
 * inert for screen readers, and it is painted in the top layer of the browser
 * —above the map and any `z-index`, without competing with them—.
 *
 * <p><strong>What is destroyed is listed.</strong> A plain «are you sure?» says
 * nothing: whoever reads it already knew they were deleting something. The
 * useful thing is to say WHAT disappears, so the detail is passed as content.
 *
 * <p><strong>The dangerous button does not get the initial focus.</strong>
 * Cancel does. If the focus fell on «Delete», an inertial Enter —the same that
 * opened the dialog— would delete the project without anyone reading anything.
 */
@Component({
  selector: 'app-confirmation-dialog',
  imports: [Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="dialog" (close)="cancel.emit()" (cancel)="cancel.emit()">
      <header class="dialog__header">
        <span class="dialog__icon" [class.dialog__icon--danger]="dangerous()">
          <app-icon [name]="dangerous() ? 'warning_amber' : 'info'" />
        </span>
        <h2>{{ title() }}</h2>
      </header>

      <div class="dialog__body">
        <p class="dialog__message">{{ message() }}</p>
        <ng-content />
      </div>

      <footer class="dialog__actions">
        <button type="button" class="btn btn--soft" #cancelButton (click)="close()">
          {{ cancelText() ?? ('common.cancel' | translate) }}
        </button>
        <button type="button"
                class="btn"
                [class.btn--danger]="dangerous()"
                [class.btn--primary]="!dangerous()"
                [disabled]="busy()"
                (click)="confirm.emit()">
          <app-icon [name]="busy() ? 'hourglass_empty' : (dangerous() ? 'delete' : 'check_circle')" />
          {{ busy() ? ('common.deleting' | translate) : (confirmText() ?? ('common.confirm' | translate)) }}
        </button>
      </footer>
    </dialog>
  `,
  styles: `
    .dialog {
      width: min(28rem, calc(100vw - 2rem));
      margin: auto;
      padding: 0;
      color: var(--ink);
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-xl);
    }

    .dialog::backdrop { background: rgba(15, 23, 42, 0.45); }

    .dialog__header {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 18px 20px 8px;
    }

    .dialog__header h2 { margin: 0; font-size: 16px; }

    .dialog__icon {
      display: inline-flex;
      padding: 8px;
      font-size: 20px;
      color: var(--pri);
      background: var(--pri-bg);
      border-radius: 50%;
    }

    .dialog__icon--danger { color: var(--danger); background: var(--danger-bg); }

    .dialog__body { padding: 0 20px; }

    .dialog__message { margin: 0; font-size: 13.5px; line-height: 1.5; }

    .dialog__actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      padding: 18px 20px 20px;
    }
  `,
})
export class ConfirmationDialog {
  readonly open = input(false);
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmText = input<string | undefined>(undefined);
  readonly cancelText = input<string | undefined>(undefined);
  readonly dangerous = input(false);
  readonly busy = input(false);

  readonly confirm = output<void>();
  readonly cancel = output<void>();

  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private readonly cancelButton = viewChild<ElementRef<HTMLButtonElement>>('cancelButton');

  constructor() {
    effect(() => {
      const el = this.dialog()?.nativeElement;
      if (!el) {
        return;
      }
      if (this.open() && !el.open) {
        // `showModal` and not `show`: it is what enables the backdrop, the focus
        // trap and the inertness of the rest of the page.
        el.showModal();
        // The focus starts on Cancel, never on the destructive button.
        queueMicrotask(() => this.cancelButton()?.nativeElement.focus());
      } else if (!this.open() && el.open) {
        el.close();
      }
    });
  }

  /** Closes through the element itself, which emits `close`. */
  protected close(): void {
    this.dialog()?.nativeElement.close();
  }
}
