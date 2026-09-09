import { Routes } from '@angular/router';

/**
 * Rutas de la aplicación.
 *
 * <p>Todas son públicas: no hay guards porque no hay sesión que proteger. El
 * proyecto guía tenía `authGuard` en cuatro de sus cinco rutas; aquí no queda
 * ni el artefacto.
 *
 * <p>Carga diferida por componente: el visor arrastra OpenLayers, que es con
 * diferencia el bloque más pesado del paquete. Quien solo abra la portada o la
 * ficha de una capa no lo descarga.
 */
export const routes: Routes = [
  {
    path: 'inicio',
    title: 'Geoportal de Aguajales — INICTEL-UNI',
    loadComponent: () =>
      import('./contextos/catalogo/presentation/inicio/inicio.component').then((m) => m.InicioComponent),
  },
  {
    // El visor sin capa seleccionada muestra el catálogo sobre el mapa.
    path: 'visor',
    title: 'Visor de ortofotos — Geoportal de Aguajales',
    loadComponent: () =>
      import('./contextos/geovisor/presentation/visor-mapa/visor-mapa.component').then((m) => m.VisorMapaComponent),
  },
  {
    // URL enlazable con una capa concreta ya activa.
    path: 'visor/:slug',
    title: 'Visor de ortofotos — Geoportal de Aguajales',
    loadComponent: () =>
      import('./contextos/geovisor/presentation/visor-mapa/visor-mapa.component').then((m) => m.VisorMapaComponent),
  },
  {
    path: 'capas/:slug',
    title: 'Detalle de capa — Geoportal de Aguajales',
    loadComponent: () =>
      import('./contextos/catalogo/presentation/capa-detalle/capa-detalle.component').then((m) => m.CapaDetalleComponent),
  },
  { path: '', redirectTo: 'inicio', pathMatch: 'full' },
  {
    path: '**',
    title: 'Página no encontrada — Geoportal de Aguajales',
    loadComponent: () =>
      import('./compartido/ui/no-encontrado.component').then((m) => m.NoEncontradoComponent),
  },
];
