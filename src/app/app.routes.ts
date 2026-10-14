import { Routes } from '@angular/router';

/**
 * Routes of the application. The `title` is a translation key
 * (see `TranslatedTitleStrategy`).
 *
 * <p>All of them are public: there are no guards because there is no session.
 *
 * <p>Lazy loading per component: the viewer brings OpenLayers, by far the
 * heaviest block of the bundle. Whoever only opens the home page or the card of a
 * layer does not download it.
 */
const home = () => import('./catalog/presentation/views/home/home').then((m) => m.Home);
const mapViewer = () =>
  import('./map-viewer/presentation/views/map-viewer/map-viewer').then((m) => m.MapViewer);
const layerDetail = () =>
  import('./catalog/presentation/views/layer-detail/layer-detail').then((m) => m.LayerDetail);
const pageNotFound = () =>
  import('./shared/presentation/views/page-not-found/page-not-found').then((m) => m.PageNotFound);

export const routes: Routes = [
  { path: 'home', title: 'titles.home', loadComponent: home },
  // The viewer without a selected layer shows the catalog over the map.
  { path: 'viewer', title: 'titles.viewer', loadComponent: mapViewer },
  // Linkable URL with a given layer already active.
  { path: 'viewer/:slug', title: 'titles.viewer', loadComponent: mapViewer },
  { path: 'layers/:slug', title: 'titles.layer-detail', loadComponent: layerDetail },
  { path: '', redirectTo: 'home', pathMatch: 'full' },
  { path: '**', title: 'titles.page-not-found', loadComponent: pageNotFound },
];
