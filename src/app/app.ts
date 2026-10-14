import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { Header } from './shared/presentation/components/header/header';
import { ToastStack } from './shared/presentation/components/toast-stack/toast-stack';

/**
 * Application container: top bar, routed view and stack of notifications.
 *
 * <p>The height is shared out with `grid` instead of computed with `calc()`: the
 * viewer needs to take exactly the remaining space so OpenLayers sizes its canvas
 * properly, and a `1fr` row achieves it without depending on the header height
 * never changing.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Header, ToastStack],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="layout">
      <app-header />
      <main class="content">
        <router-outlet />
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
    }

    .content {
      min-height: 0;
      overflow: auto;
    }
  `,
})
export class App {}
