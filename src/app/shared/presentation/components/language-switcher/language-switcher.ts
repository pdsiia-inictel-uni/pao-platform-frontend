import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { LANGUAGES, Language, rememberLanguage, supportedLanguage } from '../../../infrastructure/i18n/language';

/**
 * Switches the active language of the interface (and of the backend messages,
 * which follow it through `Accept-Language`).
 */
@Component({
  selector: 'app-language-switcher',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="switcher" role="group" [attr.aria-label]="'language.label' | translate">
      @for (language of languages; track language) {
        <button type="button"
                class="switcher__option"
                [class.switcher__option--active]="language === current()"
                [attr.aria-pressed]="language === current()"
                [attr.aria-label]="'language.' + language | translate"
                (click)="use(language)">
          {{ language.toUpperCase() }}
        </button>
      }
    </div>
  `,
  styles: `
    .switcher {
      display: inline-flex;
      padding: 2px;
      background: var(--bg-alt);
      border: 1px solid var(--border);
      border-radius: var(--radius-full);
    }

    .switcher__option {
      min-width: 34px;
      padding: 4px 8px;
      font: inherit;
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: var(--muted);
      background: transparent;
      border: 0;
      border-radius: var(--radius-full);
      cursor: pointer;
      transition: background var(--transition), color var(--transition);
    }

    .switcher__option:hover { color: var(--ink); }

    .switcher__option--active,
    .switcher__option--active:hover {
      color: #fff;
      background: var(--pri);
    }
  `,
})
export class LanguageSwitcher {
  private readonly translate = inject(TranslateService);

  protected readonly languages = LANGUAGES;
  protected readonly current = signal<Language>(supportedLanguage(this.translate.getCurrentLang()));

  protected use(language: Language): void {
    this.translate.use(language);
    rememberLanguage(language);
    this.current.set(language);
  }
}
