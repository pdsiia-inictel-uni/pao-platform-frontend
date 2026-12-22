import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { ToastStore } from '../../../../shared/application/toast.store';
import { Icon } from '../../../../shared/presentation/components/icon/icon';
import { safeNext } from '../../../application/guards';
import { SessionStore } from '../../../application/session.store';

/** Sign in, only for publishers and the administrator: a card centred over the aguajal photo. */
@Component({
  selector: 'app-sign-in',
  imports: [FormsModule, Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <img class="photo" src="/assets/img/aguajal-cover.jpg" alt="" aria-hidden="true"
           srcset="/assets/img/aguajal-cover-small.jpg 960w, /assets/img/aguajal-cover.jpg 1920w"
           sizes="100vw" width="1920" height="1439" />

      <section class="card" aria-labelledby="sign-in-title">
        <h1 id="sign-in-title" class="card__title">{{ 'auth.sign-in' | translate }}</h1>

        <form class="form" (submit)="submit($event)" novalidate>
          @if (error(); as e) {
            <p class="form-alert" role="alert"><app-icon name="error_outline" /> {{ e }}</p>
          }
          <!-- Outlined fields: the label sits on the top border. -->
          <div class="input-field">
            <label class="input-field__label" for="sign-in-email">{{ 'auth.email' | translate }}</label>
            <input placeholder=" " id="sign-in-email" type="email" name="email" [(ngModel)]="email" autocomplete="username"
                   inputmode="email" required [attr.aria-invalid]="!!error()" />
          </div>
          <div class="input-field">
            <label class="input-field__label" for="sign-in-password">{{ 'auth.password' | translate }}</label>
            <span class="secret">
              <input placeholder=" " id="sign-in-password" [type]="showPassword() ? 'text' : 'password'" name="password"
                     [(ngModel)]="password" autocomplete="current-password" required
                     [attr.aria-invalid]="!!error()" />
              <button type="button" class="secret__eye" (click)="showPassword.set(!showPassword())"
                      [attr.aria-pressed]="showPassword()" aria-controls="sign-in-password"
                      [attr.aria-label]="(showPassword() ? 'auth.hide' : 'auth.show') | translate"
                      [title]="(showPassword() ? 'auth.hide' : 'auth.show') | translate">
                <app-icon [name]="showPassword() ? 'visibility_off' : 'visibility'" />
              </button>
            </span>
          </div>
          <button type="submit" class="btn btn--primary btn--block submit"
                  [disabled]="busy() || !email.trim() || !password">
            <app-icon [name]="busy() ? 'hourglass_empty' : 'login'" />
            {{ (busy() ? 'auth.signing-in' : 'auth.sign-in') | translate }}
          </button>
        </form>
      </section>
    </div>
  `,
  styles: `
    :host { display: block; min-height: 100%; }

    /* The aguajal photo fills the page; the sign-in card floats over it. */
    .page {
      position: relative;
      display: grid;
      place-items: center;
      min-height: calc(100dvh - var(--header-h));
      padding: 32px 16px;
      overflow: hidden;
      background: var(--canopy);
    }

    .photo {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    /* Darkens the canopy so the card stands out without hiding the palms. */
    .page::after {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgb(6 40 36 / .35), rgb(6 40 36 / .6));
    }

    /* A white card with soft edges, floating over the canopy. */
    .card {
      position: relative;
      z-index: 1;
      display: flex;
      flex-direction: column;
      gap: 18px;
      width: min(100%, 380px);
      padding: 30px 28px;
      background: var(--card);
      border: 1px solid rgb(255 255 255 / .8);
      border-radius: 20px;
      box-shadow: 0 18px 48px rgb(4 28 25 / .22), 0 2px 6px rgb(4 28 25 / .08);
      animation: rise .35s ease-out both;
    }

    .card__title {
      margin: 0;
      font-size: var(--texto-lg);
      line-height: 1.3;
      text-align: center;
      color: var(--ink);
    }

    .form { display: flex; flex-direction: column; gap: 20px; padding-top: 6px; }

    .submit { margin-top: 2px; }

    @keyframes rise { from { opacity: 0; transform: translateY(8px); } }

    @media (prefers-reduced-motion: reduce) { .card { animation: none; } }
  `,
})
export class SignIn {
  /** Where to return after signing in (`?next=`), only same-site paths. */
  readonly next = input<string | undefined>(undefined);

  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastStore);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  protected email = '';
  protected password = '';
  protected readonly showPassword = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.busy() || !this.email.trim() || !this.password) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.session.signIn(this.email.trim(), this.password)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (user) => {
          this.busy.set(false);
          this.password = '';
          // A temporary password is replaced before anything else.
          void this.router.navigateByUrl(user.mustChangePassword ? '/account' : safeNext(this.next()));
        },
        error: (err) => {
          this.busy.set(false);
          this.password = '';
          this.error.set(this.toasts.errorMessage(err, this.translate.instant('errors.unexpected')));
        },
      });
  }
}
