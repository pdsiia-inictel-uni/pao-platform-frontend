import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { Icon } from '../../components/icon/icon';

@Component({
  selector: 'app-page-not-found',
  imports: [RouterLink, Icon, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="empty">
      <app-icon name="error_outline" [label]="'page-not-found.icon' | translate" />
      <h1>{{ 'page-not-found.title' | translate }}</h1>
      <p>{{ 'page-not-found.content' | translate }}</p>
      <a class="btn btn--primary" routerLink="/home">{{ 'page-not-found.go-home' | translate }}</a>
    </section>
  `,
  styles: `
    .empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 14px;
      min-height: 60vh;
      padding: 40px 20px;
      text-align: center;
    }

    app-icon { font-size: 56px; color: var(--subtle); }

    h1 { font-size: var(--texto-2xl); }

    p { color: var(--muted); }
  `,
})
export class PageNotFound {}
