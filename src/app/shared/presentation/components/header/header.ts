import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { Icon } from '../icon/icon';
import { LanguageSwitcher } from '../language-switcher/language-switcher';

/**
 * Top bar, with the institutional identity: the logos of UNI and INICTEL-UNI,
 * the name of the geoportal, the navigation and the language switcher.
 *
 * <p>Without authentication there is no avatar, user menu or sign out: that
 * block disappears instead of staying disabled.
 *
 * <p>The logos have an empty `alt`: the link is already named by the text next
 * to it, and repeating the institutions would make a screen reader read it twice.
 */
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
          <a routerLink="/home" routerLinkActive="nav__link--active" class="nav__link">
            <app-icon name="home" />
            <span>{{ 'nav.home' | translate }}</span>
          </a>
          <a routerLink="/viewer" routerLinkActive="nav__link--active" class="nav__link">
            <app-icon name="map" />
            <span>{{ 'nav.viewer' | translate }}</span>
          </a>
        </nav>
        <app-language-switcher />
      </div>
    </header>
  `,
  styles: `
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      height: var(--header-h);
      padding: 0 18px;
      background: var(--card);
      border-bottom: 1px solid var(--border);
      box-shadow: var(--shadow-xs);
      position: relative;
      z-index: 10;
    }

    .header__end { display: flex; align-items: center; gap: 12px; }

    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
      color: var(--ink);
      min-width: 0;
    }

    .brand__logos {
      flex-shrink: 0;
      width: auto;
      height: 44px;
    }

    .brand__text {
      display: flex;
      flex-direction: column;
      line-height: 1.15;
      min-width: 0;
      padding-left: 12px;
      border-left: 1px solid var(--border);
    }

    .brand__text strong {
      font-size: 15px;
      white-space: nowrap;
    }

    .brand__text small {
      font-size: 11.5px;
      color: var(--muted);
      white-space: nowrap;
    }

    .nav { display: flex; gap: 4px; }

    .nav__link {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 8px 13px;
      border-radius: var(--radius-sm);
      font-size: 14px;
      font-weight: 600;
      color: var(--ink-secondary);
      transition: background var(--transition), color var(--transition);
    }

    .nav__link app-icon { font-size: 19px; }

    .nav__link:hover {
      background: var(--pri-bg);
      color: var(--pri);
    }

    .nav__link--active {
      background: var(--pri);
      color: #fff;
    }

    .nav__link--active:hover { background: var(--pri-dark); color: #fff; }

    @media (max-width: 640px) {
      .header { padding: 0 12px; }
      .header__end { gap: 6px; }
      .brand { gap: 10px; }
      .brand__logos { height: 36px; }
      .brand__text { padding-left: 10px; }
      .brand__text strong { font-size: 13.5px; }
      .nav__link span { display: none; }
      .nav__link { padding: 10px; }
      .brand__text small { display: none; }
    }

    /* Very narrow: only the logos; they already say the name. */
    @media (max-width: 420px) {
      .brand__text { display: none; }
    }
  `,
})
export class Header {}
