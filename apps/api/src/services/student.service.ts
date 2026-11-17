import type {
  AgendaEventDto,
  CurrentUser,
  MembershipWithdrawalDto,
  MyMembershipDto,
  MySpaceDto,
} from '@uniconnect/shared';
import { HttpError } from '../lib/http-error.js';
import type { Deps } from '../types/domain.js';

/** US07 : adhésions de l'étudiant ; US13 : son espace personnel. */
export class StudentService {
  constructor(private readonly deps: Pick<Deps, 'directory' | 'members' | 'events'>) {}

  /** US07 : une seule demande par club, créée « en attente ». Une demande refusée peut être renvoyée. */
  async requestMembership(clubId: string, student: CurrentUser, message: string | null): Promise<MyMembershipDto> {
    const club = await this.deps.directory.findClubById(clubId);
    if (!club || !club.isActive) throw new HttpError(404, 'Club introuvable', 'NOT_FOUND');

    const existing = await this.deps.directory.findMembership(clubId, student.id);
    if (existing?.status === 'accepte') {
      throw new HttpError(409, 'Vous êtes déjà membre de ce club', 'ALREADY_MEMBER');
    }
    if (existing?.status === 'en_attente') throw alreadyRequested();
    if (existing) {
      const reopened = await this.deps.directory.reopenRequest(existing.id, message);
      if (!reopened) throw alreadyRequested();
      return reopened;
    }
    const created = await this.deps.directory.createRequest(clubId, student.id, message);
    if (created === 'duplicate') throw alreadyRequested();
    return created;
  }

  /**
   * US07 : annule la demande tant qu'elle est en attente, ou quitte le club si l'étudiant en est membre.
   * Le dernier responsable ne peut pas quitter son club (il resterait sans responsable).
   */
  async withdraw(clubId: string, student: CurrentUser): Promise<MembershipWithdrawalDto> {
    const membership = await this.deps.directory.findMembership(clubId, student.id);
    if (!membership) {
      throw new HttpError(404, 'Vous n’avez ni demande ni adhésion dans ce club', 'NOT_FOUND');
    }
    if (membership.status === 'refuse') {
      throw new HttpError(409, 'Cette demande a déjà été refusée', 'REQUEST_REFUSED');
    }
    if (membership.status === 'accepte' && membership.role === 'responsable') {
      if ((await this.deps.members.countResponsables(clubId)) <= 1) {
        throw new HttpError(
          409,
          'Vous êtes le seul responsable de ce club : désignez un autre responsable avant de le quitter',
          'LAST_RESPONSABLE',
        );
      }
    }
    await this.deps.directory.deleteMembership(membership.id);
    return { result: membership.status === 'accepte' ? 'left' : 'cancelled' };
  }

  /** US13 : mes clubs, mes demandes (avec leur statut) et mes événements à venir. */
  async space(student: CurrentUser): Promise<MySpaceDto> {
    const [memberships, eventIds] = await Promise.all([
      this.deps.directory.listMembershipsOf(student.id),
      this.deps.directory.registeredEventIds(student.id),
    ]);
    const now = Date.now();
    const events = (await Promise.all(eventIds.map((id) => this.deps.events.findWithClub(id))))
      .filter((e): e is AgendaEventDto => e !== null && Date.parse(e.endsAt) > now)
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));

    return {
      clubs: memberships
        .filter((m) => m.status === 'accepte' && m.club.isActive)
        .sort((a, b) => a.club.name.localeCompare(b.club.name, 'fr')),
      requests: memberships.filter((m) => m.status !== 'accepte' && m.club.isActive),
      events,
    };
  }
}

const alreadyRequested = () =>
  new HttpError(409, 'Vous avez déjà une demande en attente pour ce club', 'REQUEST_PENDING');