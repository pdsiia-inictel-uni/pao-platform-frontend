import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

import { DEFAULT_LANGUAGE } from './language';

/**
 * Sends the language of the interface to the backend with `Accept-Language`,
 * so its messages (errors, warnings, summaries and chat answers) arrive in the
 * same language as the rest of the screen.
 *
 * <p>Only for the API: the translation files and GeoServer do not need it.
 */
export const languageInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/')) {
    return next(request);
  }
  const language = inject(TranslateService).getCurrentLang() || DEFAULT_LANGUAGE;
  return next(request.clone({ setHeaders: { 'Accept-Language': language } }));
};
