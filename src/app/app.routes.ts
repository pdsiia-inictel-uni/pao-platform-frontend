import { Routes } from '@angular/router';

import { adminGuard, publisherGuard, signedInGuard, visitorGuard } from './identity/application/guards';

/** Routes of the application. */
const home = () => import('./catalog/presentation/views/home/home').then((m) => m.Home);
const mapViewer = () =>
  import('./map-viewer/presentation/views/map-viewer/map-viewer').then((m) => m.MapViewer);
const layerDetail = () =>
  import('./catalog/presentation/views/layer-detail/layer-detail').then((m) => m.LayerDetail);
const signIn = () =>
  import('./identity/presentation/views/sign-in/sign-in').then((m) => m.SignIn);
const account = () =>
  import('./identity/presentation/views/account/account').then((m) => m.Account);
const users = () =>
  import('./identity/presentation/views/users/users').then((m) => m.Users);
const newProject = () =>
  import('./projects/presentation/views/new-project/new-project').then((m) => m.NewProject);
const manageProjects = () =>
  import('./projects/presentation/views/manage-projects/manage-projects').then((m) => m.ManageProjects);
const projectDetail = () =>
  import('./projects/presentation/views/project-detail/project-detail').then((m) => m.ProjectDetail);
const pageNotFound = () =>
  import('./shared/presentation/views/page-not-found/page-not-found').then((m) => m.PageNotFound);

export const routes: Routes = [
  { path: 'home', title: 'titles.home', loadComponent: home },
  // The viewer without a selected layer shows the catalog over the map.
  { path: 'viewer', title: 'titles.viewer', loadComponent: mapViewer },
  // Linkable URL with a given layer already active.
  { path: 'viewer/:slug', title: 'titles.viewer', loadComponent: mapViewer },
  { path: 'layers/:slug', title: 'titles.layer-detail', loadComponent: layerDetail },
  { path: 'sign-in', title: 'titles.sign-in', loadComponent: signIn, canActivate: [visitorGuard] },
  { path: 'account', title: 'titles.account', loadComponent: account, canActivate: [signedInGuard] },
  { path: 'users', title: 'titles.users', loadComponent: users, canActivate: [adminGuard] },
  // Publishing a project is its own page, not a form squeezed into the viewer panel.
  { path: 'projects', title: 'titles.projects', loadComponent: manageProjects, canActivate: [publisherGuard] },
  { path: 'projects/new', title: 'titles.publish', loadComponent: newProject, canActivate: [publisherGuard] },
  { path: 'projects/:id', title: 'titles.project', loadComponent: projectDetail, canActivate: [publisherGuard] },
  { path: '', redirectTo: 'home', pathMatch: 'full' },
  { path: '**', title: 'titles.page-not-found', loadComponent: pageNotFound },
];
