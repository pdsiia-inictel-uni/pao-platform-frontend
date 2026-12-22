import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { ToastStore } from '../../../../shared/application/toast.store';
import { ConfirmationDialog } from '../../../../shared/presentation/components/confirmation-dialog/confirmation-dialog';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { LoadingIndicator } from '../../../../shared/presentation/components/loading-indicator/loading-indicator';
import { Modal } from '../../../../shared/presentation/components/modal/modal';
import {
  UserSummary,
  WithTemporaryPassword,
  fullName,
  initialsOf,
} from '../../../domain/model/user.entity';
import { UsersApi } from '../../../infrastructure/auth-api';

type Window = 'card' | 'create' | 'create-confirm' | 'issued' | 'reset' | 'delete' | null;

/** Without accents or capitals: «Núñez» is found typing «nunez». */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Users: what only the administrator does. */
@Component({
  selector: 'app-users',
  imports: [FormsModule, Icon, LoadingIndicator, Modal, ConfirmationDialog, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './users.html',
  styleUrl: './users.scss',
})
export class Users implements OnInit {
  private readonly api = inject(UsersApi);
  private readonly toasts = inject(ToastStore);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly users = signal<readonly UserSummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly query = signal('');

  protected readonly window = signal<Window>(null);
  protected readonly selected = signal<UserSummary | null>(null);
  protected readonly busy = signal(false);

  protected firstNames = '';
  protected lastNames = '';
  protected email = '';
  protected readonly formError = signal<string | null>(null);

  protected readonly issued = signal<(WithTemporaryPassword & { reason: 'created' | 'reset' }) | null>(null);
  protected readonly copied = signal(false);

  protected confirmEmail = '';
  protected readonly deleteError = signal<string | null>(null);

  protected readonly fullName = fullName;
  protected readonly initialsOf = initialsOf;

  /** The administrator first, then the publishers by name. */
  protected readonly visible = computed(() => {
    const text = normalize(this.query().trim());
    return [...this.users()]
      .filter((u) => !text || normalize(`${fullName(u)} ${u.email}`).includes(text))
      .sort((a, b) => (a.role === b.role ? fullName(a).localeCompare(fullName(b)) : a.role === 'ADMIN' ? -1 : 1));
  });

  protected readonly publishers = computed(() => this.users().filter((u) => u.role === 'PUBLISHER').length);

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    this.api.getAll().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (users) => {
        this.users.set(users);
        this.loading.set(false);
        const selected = this.selected();
        if (selected) {
          this.selected.set(users.find((u) => u.id === selected.id) ?? null);
        }
      },
      error: () => this.loading.set(false),
    });
  }

  // ── Windows ───────────────────────────────────────────────────────────────

  protected openCard(user: UserSummary): void {
    this.selected.set(user);
    this.window.set('card');
  }

  protected closeAll(): void {
    if (!this.busy()) {
      this.window.set(null);
      this.selected.set(null);
    }
  }

  protected backToCard(): void {
    const from: readonly Window[] = ['reset', 'delete'];
    if (!this.busy() && from.includes(this.window())) {
      this.window.set(this.selected() ? 'card' : null);
    }
  }

  protected openCreation(): void {
    this.firstNames = this.lastNames = this.email = '';
    this.formError.set(null);
    this.selected.set(null);
    this.window.set('create');
  }

  /** The form is checked here; the server checks it again on «Accept». */
  protected reviewCreation(event: Event): void {
    event.preventDefault();
    const email = this.email.trim();
    if (!this.firstNames.trim() || !this.lastNames.trim() || !email) {
      this.formError.set(this.translate.instant('users.fill-all'));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.formError.set(this.translate.instant('users.bad-email'));
      return;
    }
    this.formError.set(null);
    this.window.set('create-confirm');
  }

  protected backToForm(): void {
    if (!this.busy()) {
      this.window.set('create');
    }
  }

  protected askDelete(): void {
    this.confirmEmail = '';
    this.deleteError.set(null);
    this.window.set('delete');
  }

  // ── Actions ───────────────────────────────────────────────────────────────

  protected create(): void {
    this.busy.set(true);
    this.api.create({ firstNames: this.firstNames.trim(), lastNames: this.lastNames.trim(), email: this.email.trim() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.busy.set(false);
          this.show(result, 'created');
          this.load();
        },
        error: (err) => {
          // Back to the form, with the reason (for example, the email is taken).
          this.busy.set(false);
          this.formError.set(this.toasts.errorMessage(err, this.translate.instant('errors.unexpected')));
          this.window.set('create');
        },
      });
  }

  protected reset(): void {
    const user = this.selected();
    if (!user) {
      return;
    }
    this.busy.set(true);
    this.api.resetPassword(user.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.busy.set(false);
        this.show(result, 'reset');
        this.load();
      },
      error: () => this.busy.set(false),
    });
  }

  protected canConfirmDelete(): boolean {
    const user = this.selected();
    return !!user && this.confirmEmail.trim().toLowerCase() === user.email.toLowerCase();
  }

  protected remove(): void {
    const user = this.selected();
    if (!user || !this.canConfirmDelete()) {
      this.deleteError.set(this.translate.instant('users.type-email'));
      return;
    }
    this.busy.set(true);
    this.api.delete(user.id, this.confirmEmail.trim()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.busy.set(false);
        this.window.set(null);
        this.selected.set(null);
        this.toasts.success(this.translate.instant('users.deleted', {
          name: fullName(user), projects: result.projects }));
        this.load();
      },
      error: (err) => {
        this.busy.set(false);
        this.deleteError.set(this.toasts.errorMessage(err, this.translate.instant('errors.unexpected')));
      },
    });
  }

  private show(result: WithTemporaryPassword, reason: 'created' | 'reset'): void {
    this.copied.set(false);
    this.issued.set({ ...result, reason });
    this.window.set('issued');
  }

  /** «Done»: the password is never shown again. */
  protected closeIssued(): void {
    this.issued.set(null);
    this.window.set(null);
    this.selected.set(null);
  }

  protected copy(): void {
    const issued = this.issued();
    if (!issued) {
      return;
    }
    void navigator.clipboard?.writeText(issued.temporaryPassword).then(
      () => this.copied.set(true),
      () => this.copied.set(false),
    );
  }

  protected message(key: string): string {
    const user = this.selected();
    return user ? this.translate.instant(key, { name: fullName(user) }) : '';
  }
}
