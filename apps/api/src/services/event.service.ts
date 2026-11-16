import {
  AGENDA_PAGE_SIZE,
  canSeeContent,
  type AgendaEventDto,
  type AgendaPageDto,
  type CurrentUser,
  type EventDto,
  type EventInput,
} from '@uniconnect/shared';
import { HttpError } from '../lib/http-error.js';
import type { Deps } from '../types/domain.js';

/** US22 : un contenu masqué n'est plus visible que des administrateurs. */
const isAdmin = (viewer: CurrentUser | null) => viewer?.role === 'administrateur' && viewer.status === 'actif';

const notFound = () => new HttpError(404, 'Événement introuvable', 'NOT_FOUND');

/** US05 : agenda public ; US11 : création, modification et annulation des événements d'un club. */
export class EventService {
  constructor(private readonly deps: Pick<Deps, 'events' | 'members'>) {}

  /**
   * US05 : événements à venir visibles par `viewer` (null = visiteur non connecté), triés par date, paginés.
   * US16 : les événements « membres » ne sont renvoyés qu'aux membres du club et aux administrateurs.
   */
  async listUpcoming(viewer: CurrentUser | null, page: number): Promise<AgendaPageDto> {
    const admin = isAdmin(viewer);
    const memberClubIds = admin
      ? ('all' as const)
      : viewer
        ? [...new Set([...viewer.managedClubIds, ...(await this.deps.members.clubIdsOf(viewer.id))])]
        : [];
    const { events, total } = await this.deps.events.listUpcoming({
      after: new Date().toISOString(),
      page,
      pageSize: AGENDA_PAGE_SIZE,
      includeHidden: admin,
      memberClubIds,
    });
    return { events, page, pageSize: AGENDA_PAGE_SIZE, total };
  }

  /** US05 : détail d'un événement ; 404 s'il n'existe pas ou si `viewer` n'a pas le droit de le voir. */
  async getVisible(eventId: string, viewer: CurrentUser | null): Promise<AgendaEventDto> {
    const event = await this.deps.events.findWithClub(eventId, { includeHidden: isAdmin(viewer) });
    if (!event) throw notFound();
    if (event.visibility !== 'public') {
      const isClubMember =
        !!viewer &&
        (viewer.managedClubIds.includes(event.clubId) || (await this.deps.members.isMember(event.clubId, viewer.id)));
      if (!canSeeContent(event.visibility, viewer ? { ...viewer, isClubMember } : null)) throw notFound();
    }
    return event;
  }

  /** Tous les événements du club, annulés compris (espace « Gérer mon club »), du plus proche au plus lointain. */
  listByClub(clubId: string, viewer: CurrentUser): Promise<EventDto[]> {
    return this.deps.events.listByClub(clubId, { includeHidden: isAdmin(viewer) });
  }

  create(clubId: string, input: EventInput): Promise<EventDto> {
    return this.deps.events.create(clubId, input);
  }

  /** La capacité ne peut pas descendre sous le nombre d'inscrits ; un événement annulé n'est plus modifiable. */
  async update(clubId: string, eventId: string, input: EventInput, actor: CurrentUser): Promise<EventDto> {
    const current = await this.findOrThrow(clubId, eventId, actor);
    if (current.status === 'annule') {
      throw new HttpError(409, 'Un événement annulé ne peut plus être modifié', 'EVENT_CANCELLED');
    }
    if (input.capacity < current.registeredCount) {
      throw new HttpError(
        409,
        `La capacité ne peut pas être inférieure au nombre d'inscrits (${current.registeredCount})`,
        'CAPACITY_BELOW_REGISTRATIONS',
      );
    }
    const updated = await this.deps.events.update(clubId, eventId, input);
    if (updated === 'not_found') throw notFound();
    return updated;
  }

  /** L'événement annulé reste visible avec le statut « annulé » ; annuler deux fois ne change rien. */
  async cancel(clubId: string, eventId: string, actor: CurrentUser): Promise<EventDto> {
    const current = await this.findOrThrow(clubId, eventId, actor);
    if (current.status === 'annule') return current;
    const cancelled = await this.deps.events.cancel(clubId, eventId);
    if (cancelled === 'not_found') throw notFound();
    return cancelled;
  }

  /** US22 : un événement masqué ne peut plus être géré que par un administrateur. */
  private async findOrThrow(clubId: string, eventId: string, actor: CurrentUser): Promise<EventDto> {
    const event = await this.deps.events.find(clubId, eventId, { includeHidden: isAdmin(actor) });
    if (!event) throw notFound();
    return event;
  }
}
