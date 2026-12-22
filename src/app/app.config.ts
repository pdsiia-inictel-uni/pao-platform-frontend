import {
  ApplicationConfig,
  provideAppInitializer,
  inject,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  TitleStrategy,
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
} from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';

import { routes } from './app.routes';
import { SessionStore } from './identity/application/session.store';
import { httpErrorInterceptor } from './shared/infrastructure/http-error.interceptor';
import { DEFAULT_LANGUAGE, initializeLanguage } from './shared/infrastructure/i18n/language';
import { languageInterceptor } from './shared/infrastructure/i18n/language.interceptor';
import { TranslatedTitleStrategy } from './shared/infrastructure/i18n/translated-title.strategy';

/** Composition of the application. */
export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideBrowserGlobalErrorListeners(),

    provideRouter(
      routes,
      // Binds :slug of the route directly to an input of the component.
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' }),
    ),
    { provide: TitleStrategy, useClass: TranslatedTitleStrategy },

    provideHttpClient(withInterceptors([languageInterceptor, httpErrorInterceptor])),

    provideTranslateService({
      loader: provideTranslateHttpLoader({ prefix: './i18n/', suffix: '.json' }),
      fallbackLang: DEFAULT_LANGUAGE,
    }),
    provideAppInitializer(initializeLanguage),
    provideAppInitializer(() => inject(SessionStore).load()),
  ],
};
