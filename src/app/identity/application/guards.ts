import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { SessionStore } from './session.store';

/** The guards only spare a useless screen: the server checks every request again. */
export const signedInGuard: CanActivateFn = (_, state) => {
  const session = inject(SessionStore);
  return session.signedIn()
    || inject(Router).createUrlTree(['/sign-in'], { queryParams: { next: state.url } });
};

export const adminGuard: CanActivateFn = (_, state) => {
  const session = inject(SessionStore);
  const router = inject(Router);
  if (!session.signedIn()) {
    return router.createUrlTree(['/sign-in'], { queryParams: { next: state.url } });
  }
  if (session.mustChangePassword()) {
    return router.createUrlTree(['/account']);
  }
  return session.isAdmin() || router.createUrlTree(['/viewer']);
};

/** Whoever is already signed in has nothing to do on the sign-in page. */
/** Publishing: a signed-in user with a final password. */
export const publisherGuard: CanActivateFn = (_, state) => {
  const session = inject(SessionStore);
  const router = inject(Router);
  if (!session.signedIn()) {
    return router.createUrlTree(['/sign-in'], { queryParams: { next: state.url } });
  }
  return !session.mustChangePassword() || router.createUrlTree(['/account']);
};

export const visitorGuard: CanActivateFn = () => {
  const session = inject(SessionStore);
  return !session.signedIn() || inject(Router).createUrlTree(['/viewer']);
};

export function safeNext(next: string | null | undefined): string {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/sign-in')
    ? next : '/viewer';
}
