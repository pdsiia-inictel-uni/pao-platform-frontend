import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';

import { ToastService } from '../ui/toast.service';

/**
 * Traduce los fallos HTTP a avisos legibles.
 *
 * <p>Único interceptor de la aplicación: no hay token que adjuntar.
 *
 * <p>Algunos códigos NO se notifican aquí porque los redacta el componente que
 * hizo la petición, junto al control que lo provocó. Un aviso flotante que dice
 * «el archivo no declara sistema de referencia» aparece en una esquina y
 * desaparece, cuando quien lo lee necesita tenerlo delante mientras decide qué
 * hacer.
 */

/**
 * Códigos que gestiona el componente que hizo la petición, no este interceptor.
 * - 404: la ficha de una capa lo explica en su propia página; el visor, en su aviso.
 * - 413: el archivo supera el tamaño máximo.
 * - 415: tipo de contenido no admitido.
 * - 422: el archivo no sirve como ortofoto (mensaje explicativo del servidor).
 */
const GESTIONADOS_POR_EL_COMPONENTE = new Set([404, 413, 415, 422]);

export const errorInterceptor: HttpInterceptorFn = (peticion, siguiente) => {
  const toasts = inject(ToastService);

  return siguiente(peticion).pipe(
    catchError((error: HttpErrorResponse) => {
      if (GESTIONADOS_POR_EL_COMPONENTE.has(error.status)) {
        return throwError(() => error);
      }

      switch (error.status) {
        case 0:
          toasts.error('No se pudo conectar con el servidor. Revise su conexión.');
          break;

        case 429:
          // El mensaje del servidor distingue «demasiadas subidas seguidas» de
          // «el servidor está procesando otras cargas», y esa diferencia le dice
          // al usuario si debe esperar minutos o segundos.
          toasts.warning(toasts.mensajeDeError(
            error, 'Ha realizado muchas peticiones seguidas. Espere unos segundos antes de continuar.'));
          break;

        case 503:
          toasts.error('El servicio no está disponible en este momento.');
          break;

        default:
          toasts.error(toasts.mensajeDeError(error, 'Ocurrió un error inesperado.'));
      }

      return throwError(() => error);
    }),
  );
};
