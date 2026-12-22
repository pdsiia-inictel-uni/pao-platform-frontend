import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { catchError, throwError } from 'rxjs';

import { SessionStore } from '../../identity/application/session.store';
import { ERRORS_SHOWN_BY_THE_FORM } from '../../identity/infrastructure/auth-api';
import { ToastStore } from '../application/toast.store';

/** Turns HTTP failures into readable notifications. */

/** Codes handled by the component that made the request, not by this interceptor. */
const HANDLED_BY_THE_COMPONENT = new Set([404, 413, 415, 422]);

export const httpErrorInterceptor: HttpInterceptorFn = (request, next) => {
  // The services are resolved only when a request FAILS, never up front.
  const injector = inject(Injector);

  return next(request).pipe(
    catchError((error: HttpErrorResponse) => {
      if (HANDLED_BY_THE_COMPONENT.has(error.status)
          || (request.context.get(ERRORS_SHOWN_BY_THE_FORM) && error.status !== 0)) {
        return throwError(() => error);
      }
      const toasts = injector.get(ToastStore);
      const translate = injector.get(TranslateService);

      switch (error.status) {
        case 401: {
          const session = injector.get(SessionStore);
          toasts.warning(translate.instant(session.signedIn() ? 'auth.session-ended'
                                                             : 'auth.sign-in-required'));
          session.expire();
          break;
        }

        case 0:
          toasts.error(translate.instant('errors.no-connection-check'));
          break;

        case 429:
          toasts.warning(toasts.errorMessage(error, translate.instant('errors.too-many-requests')));
          break;

        case 503:
          toasts.error(translate.instant('errors.service-unavailable'));
          break;

        default:
          toasts.error(toasts.errorMessage(error, translate.instant('errors.unexpected')));
      }

      return throwError(() => error);
    }),
  );
};
