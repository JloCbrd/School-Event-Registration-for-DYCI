import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService, Role } from '../services/auth.service';

/**
 * Route guard. Usage: canActivate: [roleGuard('organizer')]
 * - Not signed in: go to the sign-in page.
 * - Signed in with another role: go to that role's home page.
 */
export function roleGuard(...allowed: Role[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    const session = auth.session();

    if (!session) {
      return router.createUrlTree(['/sign-in']);
    }
    return allowed.includes(session.role) ? true : router.parseUrl(auth.homePath());
  };
}

/** Keeps signed-in users away from the sign-in page. */
export const signedOutGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.session() ? inject(Router).parseUrl(auth.homePath()) : true;
};
