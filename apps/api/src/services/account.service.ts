import type { AdminUserDto, CurrentUser, UpdateUserInput } from '@uniconnect/shared';
import { HttpError } from '../lib/http-error.js';
import type { Deps } from '../types/domain.js';

/** US19 : gestion des comptes par l'administration (rôle, suspension, réactivation). */
export class AccountService {
  constructor(private readonly deps: Pick<Deps, 'users' | 'identity'>) {}

  list(query: string): Promise<AdminUserDto[]> {
    return this.deps.users.list(query);
  }

  /**
   * Un administrateur ne peut ni se suspendre ni changer son propre rôle.
   * Un compte suspendu est refusé dès sa prochaine requête et bloqué chez Clerk ; la réactivation défait les deux.
   */
  async update(actor: CurrentUser, targetId: string, patch: UpdateUserInput): Promise<AdminUserDto> {
    if (targetId === actor.id) {
      throw new HttpError(409, 'Vous ne pouvez pas modifier votre propre compte', 'CANNOT_EDIT_SELF');
    }
    const target = await this.deps.users.findAdmin(targetId);
    if (!target) throw new HttpError(404, 'Compte introuvable', 'NOT_FOUND');

    if (patch.role && patch.role !== target.role) {
      await this.deps.users.setRole(target.id, patch.role);
    }
    if (patch.status && patch.status !== target.status) {
      await this.deps.users.setStatus(target.id, patch.status);
      await this.syncLogin(target.id, patch.status === 'suspendu');
    }
    return (await this.deps.users.findAdmin(target.id))!;
  }

  /** Blocage de la connexion chez Clerk. Un échec n'annule pas la suspension locale, déjà effective. */
  private async syncLogin(userId: string, banned: boolean): Promise<void> {
    const clerkId = await this.deps.users.clerkIdOf(userId);
    if (!clerkId || clerkId.startsWith('seed:')) return;
    try {
      await this.deps.identity.setBanned(clerkId, banned);
    } catch (e) {
      console.error('Clerk : blocage du compte impossible', e);
    }
  }
}
