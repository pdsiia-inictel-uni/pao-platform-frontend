import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { LANGUAGES, Language, rememberLanguage, supportedLanguage } from '../../../infrastructure/i18n/language';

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
      background: var(--gris-50);
      border: 1px solid var(--gris-200);
      border-radius: var(--radius-full);
    }

    .switcher__option {
      min-width: 34px;
      padding: 4px 8px;
      font: inherit;
      font-size: var(--texto-xs);
      font-weight: var(--peso-seminegrita);
      letter-spacing: 0.04em;
      color: var(--muted);
      background: transparent;
      border: 0;
      border-radius: var(--radius-full);
      cursor: pointer;
      transition: background var(--transition), color var(--transition);
    }

    .switcher__option:hover { color: var(--marca-700); }

    /* The language in use: a white chip lifted from the track, in teal. */
    .switcher__option--active,
    .switcher__option--active:hover {
      color: var(--marca-600);
      background: var(--blanco);
      box-shadow: 0 1px 2px rgba(28, 25, 23, .08), 0 0 0 1px var(--marca-100);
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
