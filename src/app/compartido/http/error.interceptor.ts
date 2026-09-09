import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';

import { ToastService } from '../ui/toast.service';

/**
 * Traduce los fallos HTTP a avisos legibles.
 *
 * <p>Único interceptor de la aplicación. El proyecto guía tenía además un
 * `authInterceptor` que adjuntaba el token; aquí no existe porque no hay token.
 *
 * <p>El 404 NO se notifica: en este sistema significa «esa capa no está
 * publicada», y quien navega a una URL antigua debe ver un mensaje en su sitio,
 * no un aviso flotante. El 429 sí, porque explica un comportamiento que de otro
 * modo parecería una avería.
 *
 * <p>Desde la fase 5, los errores propios de una subida se dejan pasar sin
 * notificar. El motivo es el mismo que con el 404: un aviso flotante que dice
 * «el archivo no declara sistema de referencia» aparece en una esquina, dura
 * unos segundos y desaparece, cuando lo que necesita quien lo lee es tenerlo
 * delante, junto al control que lo provocó, mientras decide qué hacer. Esos
 * códigos los redacta y presenta {@code ZonaCargaComponent} en su propia vista.
 */

/**
 * Códigos que gestiona el componente que hizo la petición, no este interceptor.
 * - 413: el archivo supera el tamaño máximo.
 * - 415: tipo de contenido no admitido.
 * - 422: el archivo no sirve como ortofoto (mensaje explicativo del servidor).
 */
const GESTIONADOS_POR_EL_COMPONENTE = new Set([404, 413, 415, 422]);

/** Rutas cuyo 429 explica una cuota de subida, no un exceso de clics. */
const RUTA_CARGAS = '/cargas';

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
          // al usuario si debe esperar minutos o segundos. Perderla sustituyendo
          // el texto por uno genérico haría el aviso inútil justo aquí.
          toasts.warning(
            peticion.url.includes(RUTA_CARGAS)
              ? toasts.mensajeDeError(error, 'Espere unos minutos antes de volver a cargar.')
              : 'Ha realizado muchas consultas seguidas. Espere unos segundos antes de continuar.',
          );
          break;

        case 503:
          toasts.error('El servicio de mapas no está disponible en este momento.');
          break;

        default:
          toasts.error(toasts.mensajeDeError(error, 'Ocurrió un error inesperado.'));
      }

      return throwError(() => error);
    }),
  );
};
