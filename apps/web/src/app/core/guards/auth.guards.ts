import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { can, type Action } from '@uniconnect/shared';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isAuthenticated() || inject(Router).createUrlTree(['/connexion']);
};

/** Meme regle `can()` que l'API : l'API reste l'autorite (403), le guard ne fait que masquer. */
export const permissionGuard =
  (action: Action): CanActivateFn =>
  () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    if (!auth.isAuthenticated()) return router.createUrlTree(['/connexion']);
    return can(auth.user(), action) || router.createUrlTree(['/']);
  };