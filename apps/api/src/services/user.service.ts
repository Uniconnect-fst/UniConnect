import type { CurrentUser, StudentSummary } from '@uniconnect/shared';
import type { Request } from 'express';
import { HttpError } from '../lib/http-error.js';
import type { Deps } from '../types/domain.js';

export class UserService {
  constructor(private readonly deps: Pick<Deps, 'identity' | 'users' | 'adminEmails'>) {}

  /**
   * US01 : authentifie la requête (jeton Clerk), retrouve ou crée l'utilisateur local
   * et refuse les comptes suspendus ou dont l'e-mail n'est pas vérifié.
   */
  async authenticate(req: Request): Promise<CurrentUser> {
    const clerkId = await this.deps.identity.getClerkId(req);
    if (!clerkId) throw new HttpError(401, 'Authentification requise', 'UNAUTHENTICATED');

    let user = await this.deps.users.findByClerkId(clerkId);
    if (!user) {
      const identity = await this.deps.identity.fetchProfile(clerkId);
      if (!identity.emailVerified) {
        throw new HttpError(403, 'Adresse e-mail non vérifiée', 'EMAIL_NOT_VERIFIED');
      }
      const role = this.deps.adminEmails.has(identity.email.toLowerCase()) ? 'administrateur' : 'etudiant';
      user = await this.deps.users.create(identity, role);
    }
    if (user.status === 'suspendu') {
      throw new HttpError(403, 'Compte suspendu', 'ACCOUNT_SUSPENDED');
    }
    return user;
  }

  /** Comme `authenticate`, mais null pour un visiteur ; un compte suspendu est traité en visiteur. */
  async authenticateOptional(req: Request): Promise<CurrentUser | null> {
    if (!(await this.deps.identity.getClerkId(req))) return null;
    try {
      return await this.authenticate(req);
    } catch (e) {
      if (e instanceof HttpError && e.code === 'ACCOUNT_SUSPENDED') return null;
      throw e;
    }
  }

  /** US17 : étudiants actifs pouvant être désignés responsables. */
  searchStudents(query: string): Promise<StudentSummary[]> {
    return this.deps.users.searchStudents(query);
  }
}
