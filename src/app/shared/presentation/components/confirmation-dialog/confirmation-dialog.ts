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


/** Confirmation dialog for irreversible actions. */
@Component({
  selector: 'app-confirmation-dialog',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="dialog" (close)="cancel.emit()" (cancel)="cancel.emit()">
      <h2 class="dialog__title">{{ title() }}</h2>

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
                [disabled]="busy() || blocked()"
                (click)="confirm.emit()">
          {{ busy() ? (busyText() ?? ('common.deleting' | translate)) : (confirmText() ?? ('common.confirm' | translate)) }}
        </button>
      </footer>
    </dialog>
  `,
  styles: `
    .dialog {
      width: min(30rem, calc(100vw - 2rem));
      margin: auto;
      padding: 0;
      color: var(--texto-principal);
      background: var(--blanco);
      border: 0;
      border-radius: var(--radio);
      box-shadow: var(--shadow-lg);
    }

    .dialog::backdrop { background: var(--velo); }
    .dialog__title { margin: 0; padding: 1rem 1.25rem .25rem; font-size: var(--texto-lg); }
    .dialog__body { padding: .5rem 1.25rem .25rem; }
    .dialog__message { margin: 0; font-size: var(--texto-sm); color: var(--texto-secundario); }

    .dialog__actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: .6rem;
      padding: 1rem 1.25rem 1.25rem;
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
  /** What the confirm button says while it works. Deleting is the most common case. */
  readonly busyText = input<string | undefined>(undefined);
  /** The action cannot be confirmed yet (for example, the email is not typed). */
  readonly blocked = input(false);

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
