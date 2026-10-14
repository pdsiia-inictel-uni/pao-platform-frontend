import { Provider } from '@angular/core';
import {
  TranslateLoader,
  TranslationObject,
  provideTranslateLoader,
  provideTranslateService,
} from '@ngx-translate/core';
import { Observable, of } from 'rxjs';

import en from '../../public/i18n/en.json';
import es from '../../public/i18n/es.json';

const CATALOGS: Record<'en' | 'es', TranslationObject> = { en, es };

/**
 * Serves the REAL translation files, synchronously.
 *
 * <p>The real ones and not a hand written stub: a test that passes with a key that
 * does not exist in `en.json` proves nothing about what the user will read.
 */
class StaticTranslationLoader implements TranslateLoader {
  getTranslation(language: string): Observable<TranslationObject> {
    return of(CATALOGS[language as 'en' | 'es'] ?? en);
  }
}

/** Translation providers for component tests, in the requested language. */
export function provideTestTranslations(language: 'en' | 'es' = 'en'): Provider[] {
  return provideTranslateService({
    lang: language,
    fallbackLang: 'en',
    loader: provideTranslateLoader(StaticTranslationLoader),
  });
}
