import { can, type Action, type Resource } from '@uniconnect/shared';
import type { RequestHandler } from 'express';
import type { Deps } from '../domain.js';
import { HttpError } from '../lib/http-error.js';

/**
 * Authentifie la requete (jeton Clerk), retrouve ou cree l'utilisateur local
 * et refuse les comptes suspendus ou dont l'e-mail n'est pas verifie.
 */
export function requireUser(deps: Deps): RequestHandler {
  return async (req, _res, next) => {
    const clerkId = await deps.identity.getClerkId(req);
    if (!clerkId) throw new HttpError(401, 'Authentification requise', 'UNAUTHENTICATED');

    let user = await deps.users.findByClerkId(clerkId);
    if (!user) {
      const identity = await deps.identity.fetchProfile(clerkId);
      if (!identity.emailVerified) {
        throw new HttpError(403, 'Adresse e-mail non vérifiée', 'EMAIL_NOT_VERIFIED');
      }
      const role = deps.adminEmails.has(identity.email.toLowerCase()) ? 'administrateur' : 'etudiant';
      user = await deps.users.create(identity, role);
    }
    if (user.status === 'suspendu') {
      throw new HttpError(403, 'Compte suspendu', 'ACCOUNT_SUSPENDED');
    }
    req.user = user;
    next();
  };
}

/** Refuse (403) toute action non autorisee, selon les regles partagees `can()`. */
export function requirePermission(action: Action, resourceOf?: (req: Express.Request) => Resource): RequestHandler {
  return (req, _res, next) => {
    if (!can(req.user, action, resourceOf?.(req))) {
      throw new HttpError(403, 'Action non autorisée', 'FORBIDDEN');
    }
    next();
  };
}