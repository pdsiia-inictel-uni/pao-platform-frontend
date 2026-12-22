import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '../../../../identity/application/session.store';
import { initialsOf } from '../../../../identity/domain/model/user.entity';
import { Icon } from '../icon/icon';
import { LanguageSwitcher } from '../language-switcher/language-switcher';

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, Icon, LanguageSwitcher, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="header">
      <a class="brand" routerLink="/home">
        <img class="brand__logos" src="assets/img/footer-logos.png" alt="" width="339" height="204" />
        <span class="brand__text">
          <strong>{{ 'app.title' | translate }}</strong>
          <small>{{ 'app.subtitle' | translate }}</small>
        </span>
      </a>

      <div class="header__end">
        <nav class="nav" [attr.aria-label]="'nav.label' | translate">
          <a routerLink="/home" routerLinkActive="nav__link--active" class="nav__link"
             [attr.title]="'nav.home' | translate">
            <app-icon name="home" />
            <span class="nav__text">{{ 'nav.home' | translate }}</span>
          </a>
          <a routerLink="/viewer" routerLinkActive="nav__link--active" class="nav__link"
             [attr.title]="'nav.viewer' | translate">
            <app-icon name="map" />
            <span class="nav__text">{{ 'nav.viewer' | translate }}</span>
          </a>
        </nav>

        <span class="divider" aria-hidden="true"></span>
        <app-language-switcher />

        @if (session.user(); as user) {
          <div class="account" (keydown)="onMenuKeydown($event)">
            <button type="button" class="me" [class.me--open]="menuOpen()"
                    aria-haspopup="menu" [attr.aria-expanded]="menuOpen()" aria-controls="account-menu"
                    [attr.aria-label]="'nav.account-menu' | translate: { name: user.firstNames }"
                    (click)="toggleMenu()">
              <span class="me__data">
                <span class="me__name">{{ user.firstNames }} {{ user.lastNames }}</span>
                <span class="me__role">{{ (user.role === 'ADMIN' ? 'auth.role-admin' : 'auth.role-publisher') | translate }}</span>
              </span>
              <span class="me__avatar" aria-hidden="true">{{ initials() }}</span>
              @if (user.mustChangePassword) {
                <span class="me__alert" [title]="'account.temporary-short' | translate"></span>
              }
            </button>

            @if (menuOpen()) {
              <div id="account-menu" class="menu" role="menu">
                <div class="menu__who">
                  <strong>{{ user.firstNames }} {{ user.lastNames }}</strong>
                  <span>{{ user.email }}</span>
                </div>
                <a role="menuitem" class="menu__item" routerLink="/account" (click)="closeMenu()">
                  <app-icon name="person" /> {{ 'nav.my-account' | translate }}
                  @if (user.mustChangePassword) {
                    <span class="menu__badge">{{ 'nav.pending' | translate }}</span>
                  }
                </a>
                @if (session.canPublish()) {
                  <a role="menuitem" class="menu__item" routerLink="/projects" (click)="closeMenu()">
                    <app-icon name="folder_open" />
                    {{ (session.isAdmin() ? 'nav.projects-all' : 'nav.projects-mine') | translate }}
                  </a>
                  @if (session.isAdmin()) {
                    <a role="menuitem" class="menu__item" routerLink="/users" (click)="closeMenu()">
                      <app-icon name="group" /> {{ 'nav.users' | translate }}
                    </a>
                  }
                }
                <span class="menu__separator" role="separator"></span>
                <button type="button" role="menuitem" class="menu__item" (click)="signOut()">
                  <app-icon name="logout" /> {{ 'auth.sign-out' | translate }}
                </button>
              </div>
            }
          </div>
        } @else if (session.loaded()) {
          <a routerLink="/sign-in" class="btn btn--soft btn--compact sign-in">
            <app-icon name="login" />
            <span>{{ 'auth.sign-in' | translate }}</span>
          </a>
        }
      </div>
    </header>
  `,
  styles: `
    :host { display: block; }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      height: var(--header-h);
      padding: 0 1.5rem;
      background: var(--blanco);
      border-bottom: 1px solid var(--gris-200);
      /* A soft shadow instead of a hard line: the bar floats over the page. */
      box-shadow: 0 6px 18px -14px rgba(15, 109, 122, .45);
      position: relative;
      z-index: 10;
    }

    .header__end { display: flex; align-items: center; gap: .75rem; min-width: 0; }

    .brand {
      display: flex;
      align-items: center;
      gap: .85rem;
      min-width: 0;
      color: var(--texto-principal);
    }

    .brand:hover { color: var(--texto-principal); }

    .brand__logos { flex-shrink: 0; width: auto; height: 44px; }

    .brand__text {
      display: flex;
      flex-direction: column;
      gap: .1rem;
      min-width: 0;
      padding-left: .85rem;
      border-left: 1px solid var(--gris-200);
      line-height: var(--interlineado-compacto);
    }

    .brand__text strong {
      overflow: hidden;
      font-size: var(--texto-base);
      font-weight: var(--peso-seminegrita);
      letter-spacing: var(--espaciado-titulo);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .brand__text small {
      overflow: hidden;
      font-size: var(--texto-xs);
      color: var(--texto-tenue);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* ── Navigation: the active page with its background, as in the inventory menu ── */
    .nav { display: flex; gap: .25rem; }

    .nav__link {
      display: inline-flex;
      align-items: center;
      gap: .4rem;
      height: var(--alto-control-sm);
      padding: 0 .8rem;
      border-radius: var(--radius-full);
      font-size: var(--texto-sm);
      font-weight: var(--peso-medio);
      color: var(--texto-secundario);
      transition: background .15s, color .15s, box-shadow .15s;
    }

    .nav__link app-icon { font-size: 16px; color: var(--texto-tenue); transition: color .15s; }
    .nav__link:hover { background: var(--marca-50); color: var(--marca-800); }
    .nav__link:hover app-icon { color: var(--marca-600); }

    /* The page you are on: a light teal pill, never a dark block. */
    .nav__link--active,
    .nav__link--active:hover {
      background: var(--marca-50);
      color: var(--marca-600);
      font-weight: var(--peso-seminegrita);
      box-shadow: inset 0 0 0 1px var(--marca-100);
    }
    .nav__link--active app-icon { color: var(--marca-600); }

    .divider { width: 1px; height: 24px; background: var(--gris-200); }

    /* ── Who is here: name and role, then the initials ── */
    .me {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: .6rem;
      padding: .1rem .15rem .1rem .6rem;
      border: 1px solid transparent;
      border-radius: var(--radius-full);
      color: var(--texto-principal);
      transition: background .15s, border-color .15s;
    }

    .me:hover, .me--active { background: var(--marca-50); border-color: var(--marca-100); color: var(--texto-principal); }

    .me__data {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      max-width: 15rem;
      line-height: var(--interlineado-medio);
    }

    .me__name {
      max-width: 100%;
      overflow: hidden;
      font-size: var(--texto-sm);
      font-weight: var(--peso-seminegrita);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .me__role { font-size: var(--texto-xs); color: var(--texto-tenue); }

    .me__avatar {
      display: grid;
      flex-shrink: 0;
      place-items: center;
      width: 28px;
      height: 28px;
      font-size: var(--texto-xs);
      font-weight: var(--peso-negrita);
      letter-spacing: var(--espaciado-abierto);
      color: var(--marca-700);
      background: var(--marca-100);
      border-radius: 50%;
      box-shadow: 0 0 0 2px var(--blanco), 0 0 0 3px var(--marca-100);
    }

    /* A temporary password is still pending: a dot, explained on hover and in the page. */
    .me__alert {
      position: absolute;
      top: 2px;
      right: 2px;
      width: 10px;
      height: 10px;
      background: var(--ambar);
      border: 2px solid var(--blanco);
      border-radius: 50%;
    }

    /* «Sign in»: light, with the colour of the geoportal, and easy to find. */
    .sign-in {
      gap: .4rem;
      padding: 0 .9rem;
      color: var(--marca-600);
      background: var(--marca-50);
      border: 1px solid var(--marca-100);
      border-radius: var(--radius-full);
      font-weight: var(--peso-seminegrita);
    }
    .sign-in:hover:not(:disabled) { color: var(--marca-700); background: var(--marca-100); border-color: var(--marca-100); }

    /* ── Account menu ── */
    .account { position: relative; }
    .me { font: inherit; background: transparent; cursor: pointer; }
    .me--open { background: var(--marca-50); border-color: var(--marca-100); }

    .menu {
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      z-index: 60;
      display: flex;
      flex-direction: column;
      min-width: 15rem;
      padding: .35rem;
      background: var(--blanco);
      border: 1px solid var(--gris-200);
      border-radius: var(--radio);
      box-shadow: var(--shadow-lg);
    }

    .menu__who {
      display: flex;
      flex-direction: column;
      gap: .1rem;
      padding: .5rem .65rem .6rem;
      margin-bottom: .25rem;
      border-bottom: 1px solid var(--gris-100);
      line-height: var(--interlineado-medio);
    }

    .menu__who strong { font-size: var(--texto-sm); font-weight: var(--peso-seminegrita); }
    .menu__who span { font-size: var(--texto-xs); color: var(--texto-tenue); overflow-wrap: anywhere; }

    .menu__item {
      display: flex;
      align-items: center;
      gap: .65rem;
      min-height: var(--alto-control);
      padding: 0 .65rem;
      font: inherit;
      font-size: var(--texto-sm);
      color: var(--texto-secundario);
      text-align: left;
      background: transparent;
      border: 0;
      border-radius: var(--radio-md);
      cursor: pointer;
    }

    .menu__item app-icon { font-size: 18px; color: var(--texto-tenue); }
    .menu__item:hover, .menu__item:focus-visible { background: var(--marca-50); color: var(--marca-800); }
    .menu__item:hover app-icon, .menu__item:focus-visible app-icon { color: var(--marca-600); }
    .menu__item:focus-visible { outline: 2px solid var(--marca-600); outline-offset: -2px; }

    .menu__badge {
      margin-left: auto;
      padding: .1rem .4rem;
      font-size: var(--texto-xs);
      color: var(--ambar);
      background: var(--ambar-suave);
      border-radius: var(--radio-sm);
    }

    .menu__separator { height: 1px; margin: .3rem .25rem; background: var(--gris-100); }

    /* Narrower: the navigation keeps its icons, the account its initials. */
    @media (max-width: 1100px) {
      .me__data { display: none; }
      .me { padding: .2rem; }
    }

    @media (max-width: 900px) {
      .header { padding: 0 1rem; gap: .6rem; }
      .header__end { gap: .4rem; }
      .nav__text { display: none; }
      .nav__link { width: var(--alto-control-sm); padding: 0; justify-content: center; }
      .brand__text small { display: none; }
    }

    @media (max-width: 640px) {
      .divider { display: none; }
      .brand { gap: .6rem; }
      .brand__logos { height: 36px; }
      .brand__text { padding-left: .6rem; }
      .brand__text strong { font-size: var(--texto-sm); }
      .sign-in span { display: none; }
    }

    /* Very narrow: only the logos; they already say the name. */
    @media (max-width: 480px) {
      .brand__text { display: none; }
    }
  `,
})
export class Header {
  protected readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly menuOpen = signal(false);
  protected readonly initials = computed(() => {
    const user = this.session.user();
    return user ? initialsOf(user) : '';
  });

  constructor() {
    // Any navigation closes it: the option chosen, but also the back button.
    this.router.events
      .pipe(filter((e) => e instanceof NavigationStart), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.menuOpen.set(false));

    // A click outside closes it, as in the inventory.
    const outside = (event: MouseEvent) => {
      const account = this.host.nativeElement.querySelector('.account');
      if (this.menuOpen() && account && !account.contains(event.target as Node)) {
        this.menuOpen.set(false);
      }
    };
    document.addEventListener('click', outside, true);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('click', outside, true));
  }

  protected toggleMenu(): void {
    this.menuOpen.update((open) => !open);
    if (this.menuOpen()) {
      // After the menu is drawn: the first option takes the focus.
      setTimeout(() => this.items()[0]?.focus());
    }
  }

  protected closeMenu(): void {
    this.menuOpen.set(false);
  }

  /** Arrows go through the options; Escape closes and returns to the button. */
  protected onMenuKeydown(event: KeyboardEvent): void {
    if (!this.menuOpen()) {
      return;
    }
    const items = this.items();
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      this.menuOpen.set(false);
      this.host.nativeElement.querySelector<HTMLElement>('.me')?.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      items[(index + step + items.length) % items.length]?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      (event.key === 'Home' ? items[0] : items[items.length - 1])?.focus();
    }
  }

  protected signOut(): void {
    this.menuOpen.set(false);
    this.session.signOut().subscribe(() => void this.router.navigateByUrl('/home'));
  }

  private items(): HTMLElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('.menu__item'));
  }
}
