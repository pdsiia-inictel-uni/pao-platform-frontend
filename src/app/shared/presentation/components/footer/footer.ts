import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '../../../../identity/application/session.store';

/** Foot of every page except the viewer, where the map takes the whole screen. */
@Component({
  selector: 'app-footer',
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer class="footer">
      <div class="footer__inner">
        <div class="footer__about">
          <a class="footer__brand" routerLink="/home">
            <img class="footer__logos" src="assets/img/footer-logos.png" alt="" width="339" height="204" />
            <span>
              <strong>{{ 'app.title' | translate }}</strong>
              <small>{{ 'app.subtitle' | translate }}</small>
            </span>
          </a>
          <p class="footer__text">{{ 'footer.about' | translate }}</p>
        </div>

        <nav class="footer__column" [attr.aria-label]="'footer.site' | translate">
          <h2>{{ 'footer.site' | translate }}</h2>
          <a routerLink="/home">{{ 'nav.home' | translate }}</a>
          <a routerLink="/viewer">{{ 'nav.viewer' | translate }}</a>
          @if (!session.user()) {
            <a routerLink="/sign-in">{{ 'footer.sign-in' | translate }}</a>
          }
        </nav>

        <div class="footer__column">
          <h2>{{ 'footer.sources' | translate }}</h2>
          <p>{{ 'footer.source-model' | translate }}</p>
          <p>{{ 'footer.source-basemap' | translate }}</p>
          <p>{{ 'footer.source-boundaries' | translate }}</p>
        </div>
      </div>

      <div class="footer__bottom">
        <p>{{ 'footer.rights' | translate: { year: year } }}</p>
      </div>
    </footer>
  `,
  styles: `
    :host { display: block; }

    /* A light, quiet foot: the same mist as the sections, so the page ends without a dark band closing it. */
    .footer {
      color: var(--muted);
      background: var(--card);
      border-top: 1px solid var(--border);
      font-size: var(--texto-sm);
    }

    .footer__inner {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1.4fr);
      gap: 32px 48px;
      max-width: calc(var(--container) + 48px);
      margin: 0 auto;
      padding: 40px 24px 28px;
    }

    .footer__brand {
      display: inline-flex;
      align-items: center;
      gap: 14px;
      color: var(--ink);
      text-decoration: none;
    }
    .footer__brand:hover { color: var(--ink); }

    .footer__logos { flex-shrink: 0; width: auto; height: 44px; mix-blend-mode: multiply; }

    .footer__brand span { display: flex; flex-direction: column; line-height: var(--interlineado-compacto); }
    .footer__brand strong { font-size: var(--texto-base); font-weight: var(--peso-seminegrita); }
    .footer__brand small { font-size: var(--texto-xs); color: var(--muted); }

    .footer__text { max-width: 46ch; margin-top: 14px; line-height: var(--interlineado-normal); }

    .footer__column { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }

    .footer__column h2 {
      margin-bottom: 4px;
      font-size: var(--texto-sm);
      font-weight: var(--peso-seminegrita);
      color: var(--ink);
    }

    .footer__column a { color: var(--muted); text-decoration: none; }
    .footer__column a:hover { color: var(--pri); text-decoration: underline; text-underline-offset: 3px; }

    .footer__column p { line-height: var(--interlineado-medio); }

    /* The global paragraph colour is darker: here they inherit the soft one. */
    .footer p { color: inherit; }

    /* The last line: small, soft and centred, it only closes the page. */
    .footer__bottom {
      max-width: calc(var(--container) + 48px);
      margin: 0 auto;
      padding: 14px 24px 18px;
      font-size: var(--texto-xs);
      color: var(--muted);
      text-align: center;
      border-top: 1px solid var(--border);
    }

    @media (max-width: 860px) {
      .footer__inner { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
      .footer__about { grid-column: 1 / -1; }
    }

    @media (max-width: 520px) {
      .footer__inner { grid-template-columns: minmax(0, 1fr); gap: 24px; padding-top: 32px; }
    }
  `,
})
export class Footer {
  protected readonly session = inject(SessionStore);
  protected readonly year = new Date().getFullYear();
}
