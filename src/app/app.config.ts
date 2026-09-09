import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';

import { routes } from './app.routes';
import { errorInterceptor } from './compartido/http/error.interceptor';

/**
 * Composición de la aplicación.
 *
 * <p>Zoneless: el andamiaje de Angular 21 no incluye zone.js. La detección de
 * cambios se dispara por señales, lo que encaja especialmente bien con
 * OpenLayers: sus manejadores (clic en el mapa, movimiento del puntero) se
 * ejecutan fuera del contexto de Angular, y con zone.js habrían necesitado
 * `NgZone.run(...)` para refrescar la vista. Escribiendo el estado en señales,
 * la actualización ocurre sola.
 *
 * <p>Sin interceptor de autenticación: no hay token que adjuntar. El único
 * interceptor traduce errores HTTP a avisos para la persona usuaria.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideBrowserGlobalErrorListeners(),

    provideRouter(
      routes,
      // Permite enlazar :slug de la ruta directamente a una input del componente.
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' }),
    ),

    provideHttpClient(withInterceptors([errorInterceptor])),
  ],
};
