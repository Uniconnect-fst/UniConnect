import type { MembershipRequestDto } from '@uniconnect/shared';
import { HttpError } from '../lib/http-error.js';
import type { Deps, MembershipDecision } from '../types/domain.js';

export class MembershipService {
  constructor(private readonly deps: Pick<Deps, 'memberships'>) {}

  /** US08 : demandes en attente, de la plus ancienne à la plus récente. */
  listPending(clubId: string): Promise<MembershipRequestDto[]> {
    return this.deps.memberships.listPending(clubId);
  }

  /** US08 : accepte ou refuse une demande encore en attente ; enregistre l'auteur et la date. */
  async decide(
    clubId: string,
    requestId: string,
    decision: MembershipDecision,
    decidedBy: string,
  ): Promise<MembershipRequestDto> {
    const result = await this.deps.memberships.decide(clubId, requestId, decision, decidedBy);
    if (result === 'not_found') throw new HttpError(404, 'Demande introuvable', 'NOT_FOUND');
    if (result === 'already_decided') {
      throw new HttpError(409, 'Cette demande a déjà été traitée', 'ALREADY_DECIDED');
    }
    return result;
  }
}
