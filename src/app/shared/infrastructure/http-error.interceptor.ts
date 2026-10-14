import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { catchError, throwError } from 'rxjs';

import { ToastStore } from '../application/toast.store';

/**
 * Turns HTTP failures into readable notifications.
 *
 * <p>Some codes are NOT notified here because the component that made the
 * request writes them, next to the control that caused them. A floating toast
 * saying «the file declares no reference system» appears in a corner and fades
 * away, when whoever reads it needs to have it in front while deciding what to do.
 */

/**
 * Codes handled by the component that made the request, not by this interceptor.
 * - 404: the layer card explains it on its own page; the viewer, in its notice.
 * - 413: the file exceeds the maximum size.
 * - 415: unsupported content type.
 * - 422: the file is not usable as an orthophoto (explanatory message of the server).
 */
const HANDLED_BY_THE_COMPONENT = new Set([404, 413, 415, 422]);

export const httpErrorInterceptor: HttpInterceptorFn = (request, next) => {
  // The services are resolved only when a request FAILS, never up front. The
  // TranslateService downloads its catalogs through HttpClient, so that request
  // goes through this interceptor while the service is still being built:
  // injecting ToastStore (which needs TranslateService) here would close the
  // cycle and Angular would abort the bootstrap with NG0200.
  const injector = inject(Injector);

  return next(request).pipe(
    catchError((error: HttpErrorResponse) => {
      if (HANDLED_BY_THE_COMPONENT.has(error.status)) {
        return throwError(() => error);
      }
      const toasts = injector.get(ToastStore);
      const translate = injector.get(TranslateService);

      switch (error.status) {
        case 0:
          toasts.error(translate.instant('errors.no-connection-check'));
          break;

        case 429:
          // The server message tells «too many uploads in a row» apart from «the
          // server is processing other uploads», and that difference tells the
          // user whether to wait minutes or seconds.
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
