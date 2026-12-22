import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { Footer } from './shared/presentation/components/footer/footer';

import { Header } from './shared/presentation/components/header/header';
import { ToastStack } from './shared/presentation/components/toast-stack/toast-stack';

/** Application container: top bar, routed view and stack of notifications. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Header, Footer, ToastStack],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="layout">
      <app-header />
      <main class="content" [class.content--paged]="paged()">
        <router-outlet />
        @if (paged()) {
          <app-footer />
        }
      </main>
    </div>
    <app-toast-stack />
  `,
  styles: `
    .layout {
      display: grid;
      grid-template-rows: auto 1fr;
      height: 100%;
      min-height: 0;
      position: relative;
    }

    .content {
      position: relative;
      min-height: 0;
      overflow: auto;
    }

    /* A column whose routed view grows: the footer ends at the window bottom. */
    .content--paged {
      display: flex;
      flex-direction: column;
    }
  `,
})
export class App {
  private readonly router = inject(Router);

  /** Only the home page has a footer: the working pages keep the whole height. */
  protected readonly paged = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects.split(/[?#]/)[0] === '/home'),
    ),
    { initialValue: false },
  );
}
