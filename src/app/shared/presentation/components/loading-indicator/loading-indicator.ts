import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

/** Waiting indicator. Pure CSS: no images or JavaScript animations. */
@Component({
  selector: 'app-loading-indicator',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrapper" role="status" [attr.aria-label]="(message() ?? 'common.loading') | translate">
      <span class="spinner"></span>
      <span class="text">{{ (message() ?? 'common.loading') | translate }}</span>
    </div>
  `,
  styles: `
    .wrapper {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 16px;
      color: var(--muted);
      font-size: var(--texto-sm);
    }

    .spinner {
      width: 18px;
      height: 18px;
      border: 2px solid var(--border);
      border-top-color: var(--pri);
      border-radius: 50%;
      animation: spin 0.7s linear infinite;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    /* Honours the system preference of reducing animations. */
    @media (prefers-reduced-motion: reduce) {
      .spinner { animation-duration: 2.5s; }
    }
  `,
})
export class LoadingIndicator {
  /** Translation key of the message; «Loading…» by default. */
  readonly message = input<string | undefined>(undefined);
}
