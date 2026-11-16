import { can, type Action, type Resource } from '@uniconnect/shared';
import type { Request, RequestHandler } from 'express';
import { HttpError } from '../lib/http-error.js';
import type { UserService } from '../services/user.service.js';

/** Authentifie la requête et place l'utilisateur local dans `req.user` (voir `UserService.authenticate`). */
export function requireUser(users: UserService): RequestHandler {
  return async (req, _res, next) => {
    req.user = await users.authenticate(req);
    next();
  };
}

/** Refuse (403) toute action non autorisée, selon les règles partagées `can()`. */
export function requirePermission(action: Action, resourceOf?: (req: Request) => Resource): RequestHandler {
  return (req, _res, next) => {
    if (!can(req.user, action, resourceOf?.(req))) {
      throw new HttpError(403, 'Action non autorisée', 'FORBIDDEN');
    }
    next();
  };
}
