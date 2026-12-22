import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { ToastStore } from '../../../../shared/application/toast.store';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { Modal } from '../../../../shared/presentation/components/modal/modal';
import { SessionStore } from '../../../application/session.store';
import { MIN_PASSWORD_LENGTH, fullName, initialsOf } from '../../../domain/model/user.entity';

@Component({
  selector: 'app-account',
  imports: [FormsModule, Icon, Modal, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (session.user(); as user) {
      <div class="page">
        <header class="who">
          <span class="who__avatar" aria-hidden="true">{{ initials() }}</span>
          <div class="who__identity">
            <h1 class="who__name">{{ name() }}</h1>
            <p class="who__role">
              {{ (user.role === 'ADMIN' ? 'auth.role-admin' : 'auth.role-publisher') | translate }}
            </p>
          </div>
        </header>

        @if (user.mustChangePassword) {
          <p class="form-alert form-alert--note" role="status">
            <app-icon name="vpn_key" /> {{ 'account.temporary-notice' | translate }}
          </p>
        }

        <div class="sheet">
          <section class="setting" aria-labelledby="data-title">
            <div class="setting__about">
              <h2 id="data-title" class="setting__title">{{ 'account.personal-title' | translate }}</h2>
            </div>
            <div class="setting__body">
              <dl class="rows">
                <div><dt>{{ 'account.first-names' | translate }}</dt><dd>{{ user.firstNames }}</dd></div>
                <div><dt>{{ 'account.last-names' | translate }}</dt><dd>{{ user.lastNames }}</dd></div>
                <div><dt>{{ 'auth.email' | translate }}</dt><dd>{{ user.email }}</dd></div>
                <div>
                  <dt>{{ 'account.role' | translate }}</dt>
                  <dd>{{ (user.role === 'ADMIN' ? 'auth.role-admin' : 'auth.role-publisher') | translate }}</dd>
                </div>
              </dl>
              @if (!user.mustChangePassword) {
                <button type="button" class="btn btn--tint" (click)="openProfile()">
                  <app-icon name="edit" /> {{ 'account.edit-profile' | translate }}
                </button>
              }
            </div>
          </section>

          <section class="setting" aria-labelledby="password-title">
            <div class="setting__about">
              <h2 id="password-title" class="setting__title">{{ 'account.password-title' | translate }}</h2>
              <p class="setting__lead">{{ 'account.password-lead' | translate: { minimum: minimum } }}</p>
            </div>
            <div class="setting__body">
              <button type="button" class="btn btn--tint" (click)="openPassword()">
                <app-icon name="vpn_key" /> {{ 'account.change-password' | translate }}
              </button>
            </div>
          </section>
        </div>
      </div>

      <!-- ── Edit profile ── -->
      <app-modal [open]="window() === 'profile'" [title]="'account.edit-profile' | translate"
                 [subtitle]="'account.profile-lead' | translate" (closed)="closeWindow()">
        <form id="profile-form" class="form" (submit)="saveProfile($event)" novalidate>
          @if (profileError(); as e) {
            <p class="form-alert" role="alert"><app-icon name="error_outline" /> {{ e }}</p>
          }
          <div class="pair">
            <label class="input-field">
              <span class="input-field__label">{{ 'account.first-names' | translate }}</span>
              <input placeholder=" " type="text" name="firstNames" [(ngModel)]="firstNames" maxlength="100" autocomplete="given-name" />
            </label>
            <label class="input-field">
              <span class="input-field__label">{{ 'account.last-names' | translate }}</span>
              <input placeholder=" " type="text" name="lastNames" [(ngModel)]="lastNames" maxlength="100" autocomplete="family-name" />
            </label>
          </div>
          <label class="input-field">
            <span class="input-field__label">{{ 'auth.email' | translate }}</span>
            <input placeholder=" " type="email" name="email" [(ngModel)]="email" maxlength="254" autocomplete="email" inputmode="email" />
            <span class="input-field__hint">{{ 'account.email-hint' | translate }}</span>
          </label>
        </form>
        <ng-container actions>
          <button type="button" class="btn btn--soft" (click)="closeWindow()">{{ 'common.cancel' | translate }}</button>
          <button type="submit" form="profile-form" class="btn btn--primary"
                  [disabled]="savingProfile() || !profileChanged()">
            {{ (savingProfile() ? 'common.saving' : 'account.save-profile') | translate }}
          </button>
        </ng-container>
      </app-modal>

      <!-- ── Change password ── -->
      <app-modal [open]="window() === 'password'" [title]="'account.change-password' | translate"
                 [subtitle]="'account.password-lead' | translate: { minimum: minimum }" (closed)="closeWindow()">
        <form id="password-form" class="form" (submit)="changePassword($event)" novalidate>
          @if (passwordError(); as e) {
            <p class="form-alert" role="alert"><app-icon name="error_outline" /> {{ e }}</p>
          }
          <div class="input-field">
            <label class="input-field__label" for="current-password">{{ (user.mustChangePassword ? 'account.temporary-password' : 'account.current-password') | translate }}</label>
            <span class="secret">
              <input placeholder=" " id="current-password" [type]="showCurrent() ? 'text' : 'password'" name="current"
                     [(ngModel)]="current" autocomplete="current-password" />
              <button type="button" class="secret__eye" (click)="showCurrent.set(!showCurrent())"
                      [attr.aria-pressed]="showCurrent()" aria-controls="current-password"
                      [attr.aria-label]="(showCurrent() ? 'auth.hide' : 'auth.show') | translate"
                      [title]="(showCurrent() ? 'auth.hide' : 'auth.show') | translate">
                <app-icon [name]="showCurrent() ? 'visibility_off' : 'visibility'" />
              </button>
            </span>
          </div>
          <div class="input-field">
            <label class="input-field__label" for="new-password">{{ 'account.new-password' | translate }}</label>
            <span class="secret">
              <input placeholder=" " id="new-password" [type]="showNext() ? 'text' : 'password'" name="next"
                     [(ngModel)]="next" autocomplete="new-password" />
              <button type="button" class="secret__eye" (click)="showNext.set(!showNext())"
                      [attr.aria-pressed]="showNext()" aria-controls="new-password"
                      [attr.aria-label]="(showNext() ? 'auth.hide' : 'auth.show') | translate"
                      [title]="(showNext() ? 'auth.hide' : 'auth.show') | translate">
                <app-icon [name]="showNext() ? 'visibility_off' : 'visibility'" />
              </button>
            </span>
            <span class="field-foot">
              <span class="field-count" [class.count--ok]="next.length >= minimum">{{ next.length }}/{{ minimum }}</span>
            </span>
          </div>
          <div class="input-field">
            <label class="input-field__label" for="repeat-password">{{ 'account.repeat-password' | translate }}</label>
            <span class="secret">
              <input placeholder=" " id="repeat-password" [type]="showRepeat() ? 'text' : 'password'" name="repeat"
                     [(ngModel)]="repeat" autocomplete="new-password"
                     [attr.aria-invalid]="mismatch()" />
              <button type="button" class="secret__eye" (click)="showRepeat.set(!showRepeat())"
                      [attr.aria-pressed]="showRepeat()" aria-controls="repeat-password"
                      [attr.aria-label]="(showRepeat() ? 'auth.hide' : 'auth.show') | translate"
                      [title]="(showRepeat() ? 'auth.hide' : 'auth.show') | translate">
                <app-icon [name]="showRepeat() ? 'visibility_off' : 'visibility'" />
              </button>
            </span>
            @if (mismatch()) {
              <span class="input-field__hint input-field__hint--bad">{{ 'account.mismatch' | translate }}</span>
            }
          </div>
        </form>
        <ng-container actions>
          <button type="button" class="btn btn--soft" (click)="closeWindow()">{{ 'common.cancel' | translate }}</button>
          <button type="submit" form="password-form" class="btn btn--primary"
                  [disabled]="savingPassword() || !current || next.length < minimum || next !== repeat">
            {{ (savingPassword() ? 'common.saving' : 'account.change-password') | translate }}
          </button>
        </ng-container>
      </app-modal>
    }
  `,
  styles: `
    :host { display: block; }
    .page { display: flex; flex-direction: column; gap: 24px; max-width: 860px; margin: 0 auto;
            padding: 40px clamp(16px, 4vw, 32px) 64px; }

    .who { display: flex; align-items: center; gap: 14px; }
    .who__avatar { display: grid; place-items: center; flex-shrink: 0; width: 48px; height: 48px;
                   font-size: var(--texto-base); font-weight: var(--peso-seminegrita);
                   color: var(--marca-700); background: var(--marca-100); border-radius: 50%; }
    .who__identity { min-width: 0; }
    .who__name { margin: 0; font-size: var(--texto-lg); overflow-wrap: anywhere; }
    .who__role { margin: 2px 0 0; font-size: var(--texto-sm); color: var(--muted); }

    .sheet { background: var(--card); border: 1px solid var(--border); border-radius: var(--radius-lg); }
    .setting { display: grid; grid-template-columns: minmax(0, 15rem) minmax(0, 1fr); gap: 16px 40px;
               padding: 24px 28px; }
    .setting + .setting { border-top: 1px solid var(--border); }
    .setting__title { margin: 0; font-size: var(--texto-base); }
    .setting__lead { margin: 4px 0 0; font-size: var(--texto-sm); line-height: 1.5; color: var(--muted); }
    .setting__body { display: flex; flex-direction: column; align-items: flex-start; gap: 16px; min-width: 0; }

    .rows { width: 100%; margin: 0; }
    .rows > div { display: grid; grid-template-columns: minmax(0, 8rem) minmax(0, 1fr); gap: 12px;
                  padding: 9px 0; border-bottom: 1px solid var(--gris-100); }
    .rows > div:first-child { padding-top: 0; }
    .rows dt { font-size: var(--texto-sm); color: var(--muted); }
    .rows dd { margin: 0; font-size: var(--texto-sm); font-weight: var(--peso-medio); color: var(--ink);
               overflow-wrap: anywhere; }

    .form { display: flex; flex-direction: column; gap: 14px; }
    .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .count--ok { color: var(--success); }
    .input-field__hint--bad { color: var(--danger); }

    /* Edit profile: the colour of the geoportal, lighter than the main action. */

    @media (max-width: 720px) {
      .setting { grid-template-columns: minmax(0, 1fr); padding: 20px; }
    }
    @media (max-width: 560px) {
      .pair { grid-template-columns: 1fr; }
      .rows > div { grid-template-columns: minmax(0, 1fr); gap: 2px; }
    }
  `,
})
export class Account {
  protected readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastStore);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly minimum = MIN_PASSWORD_LENGTH;
  protected readonly name = computed(() => (this.session.user() ? fullName(this.session.user()!) : ''));
  protected readonly initials = computed(() => (this.session.user() ? initialsOf(this.session.user()!) : ''));

  protected firstNames = '';
  protected lastNames = '';
  protected email = '';
  protected readonly savingProfile = signal(false);
  protected readonly profileError = signal<string | null>(null);

  protected current = '';
  protected next = '';
  protected repeat = '';
  protected readonly showCurrent = signal(false);
  protected readonly showNext = signal(false);
  protected readonly showRepeat = signal(false);
  protected readonly savingPassword = signal(false);
  protected readonly passwordError = signal<string | null>(null);

  /** The window open over the page, if any. */
  protected readonly window = signal<'profile' | 'password' | null>(null);

  constructor() {
    effect(() => {
      const user = this.session.user();
      if (!user) {
        // The session ended (signed out, expired, password reset by the admin).
        void this.router.navigateByUrl('/sign-in');
      } else if (user.mustChangePassword && untracked(this.window) === null) {
        // A temporary password: the only thing to do is change it.
        untracked(() => this.openPassword());
      }
    });
  }

  /** Opens «Edit profile» filled with the saved data. */
  protected openProfile(): void {
    const user = this.session.user();
    if (!user) {
      return;
    }
    this.firstNames = user.firstNames;
    this.lastNames = user.lastNames;
    this.email = user.email;
    this.profileError.set(null);
    this.window.set('profile');
  }

  protected openPassword(): void {
    this.current = this.next = this.repeat = '';
    this.showCurrent.set(false);
    this.showNext.set(false);
    this.showRepeat.set(false);
    this.passwordError.set(null);
    this.window.set('password');
  }

  protected closeWindow(): void {
    this.window.set(null);
  }

  protected mismatch(): boolean {
    return this.repeat.length > 0 && this.repeat !== this.next;
  }

  protected profileChanged(): boolean {
    const user = this.session.user();
    return !!user && (this.firstNames.trim() !== user.firstNames
      || this.lastNames.trim() !== user.lastNames || this.email.trim().toLowerCase() !== user.email);
  }

  protected saveProfile(event: Event): void {
    event.preventDefault();
    this.savingProfile.set(true);
    this.profileError.set(null);
    this.session.updateProfile({ firstNames: this.firstNames, lastNames: this.lastNames, email: this.email })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.savingProfile.set(false);
          this.window.set(null);
          this.toasts.success(this.translate.instant('account.profile-saved'));
        },
        error: (err) => {
          this.savingProfile.set(false);
          this.profileError.set(this.toasts.errorMessage(err, this.translate.instant('errors.unexpected')));
        },
      });
  }

  protected changePassword(event: Event): void {
    event.preventDefault();
    const wasTemporary = this.session.mustChangePassword();
    this.savingPassword.set(true);
    this.passwordError.set(null);
    this.session.changePassword(this.current, this.next)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.savingPassword.set(false);
          this.current = this.next = this.repeat = '';
          this.window.set(null);
          this.toasts.success(this.translate.instant('account.password-changed'));
          if (wasTemporary) {
            void this.router.navigateByUrl('/viewer');
          }
        },
        error: (err) => {
          this.savingPassword.set(false);
          this.passwordError.set(this.toasts.errorMessage(err, this.translate.instant('errors.unexpected')));
        },
      });
  }
}
