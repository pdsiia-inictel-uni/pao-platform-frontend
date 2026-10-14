import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

/** Languages of the interface. English is the default one, as in the backend. */
export const LANGUAGES = ['en', 'es'] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = 'en';

const STORAGE_KEY = 'geoportal.language';

/** `es-PE` → `es`; anything unsupported → English. */
export function supportedLanguage(tag: string | null | undefined): Language {
  const primary = (tag ?? '').toLowerCase().split('-')[0];
  return (LANGUAGES as readonly string[]).includes(primary) ? (primary as Language) : DEFAULT_LANGUAGE;
}

/**
 * Language at startup: the one the person chose last time or, the first time,
 * the one of the browser.
 *
 * <p>The choice is a per-browser convenience, so it lives in `localStorage`. It
 * can be unavailable (private mode, blocked storage): then the browser language
 * is used and nothing breaks.
 */
export function initialLanguage(): Language {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return supportedLanguage(stored);
    }
  } catch {
    // Storage not available: fall back to the browser language.
  }
  return supportedLanguage(typeof navigator !== 'undefined' ? navigator.language : null);
}

export function rememberLanguage(language: Language): void {
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // Not persisted: the choice still applies to this session.
  }
}

/**
 * Applies the initial language and keeps `<html lang>` in sync, so screen
 * readers and the browser hyphenation use the right language.
 */
export function initializeLanguage(): void {
  const translate = inject(TranslateService);
  const document = inject(DOCUMENT);
  translate.addLangs([...LANGUAGES]);
  translate.onLangChange.subscribe(({ lang }) => (document.documentElement.lang = lang));
  translate.use(initialLanguage());
}
