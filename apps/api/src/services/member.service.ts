import type { ClubMemberDto } from '@uniconnect/shared';
import { HttpError } from '../lib/http-error.js';
import type { Deps } from '../types/domain.js';

const notFound = () => new HttpError(404, 'Membre introuvable', 'NOT_FOUND');

/** US09 : membres d'un club (liste, promotion, retrait). */
export class MemberService {
  constructor(private readonly deps: Pick<Deps, 'members'>) {}

  listByClub(clubId: string): Promise<ClubMemberDto[]> {
    return this.deps.members.listByClub(clubId);
  }

  /** Promeut un membre au rôle de responsable : il obtient aussitôt l'accès à « Gérer mon club ». */
  async promote(clubId: string, memberId: string): Promise<ClubMemberDto> {
    const member = await this.deps.members.find(clubId, memberId);
    if (!member) throw notFound();
    if (member.role === 'responsable') {
      throw new HttpError(409, 'Ce membre est déjà responsable du club', 'ALREADY_RESPONSABLE');
    }
    const promoted = await this.deps.members.setRole(clubId, memberId, 'responsable');
    if (!promoted) throw notFound();
    return promoted;
  }

  /** Retire un membre du club ; le club garde toujours au moins un responsable. */
  async remove(clubId: string, memberId: string, actorId: string): Promise<void> {
    const member = await this.deps.members.find(clubId, memberId);
    if (!member) throw notFound();
    if (member.student.id === actorId) {
      throw new HttpError(409, 'Vous ne pouvez pas vous retirer vous-même du club', 'SELF_REMOVAL');
    }
    if (member.role === 'responsable' && (await this.deps.members.countResponsables(clubId)) <= 1) {
      throw new HttpError(409, 'Le club doit garder au moins un responsable', 'LAST_RESPONSABLE');
    }
    if (!(await this.deps.members.remove(clubId, memberId))) throw notFound();
  }
}
