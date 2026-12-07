import {
  AGENDA_PAGE_SIZE,
  campusDayStart,
  canSeeContent,
  type AgendaEventDto,
  type AgendaPageDto,
  type AgendaQuery,
  type CurrentUser,
  type EventDetailDto,
  type EventDto,
  type EventInput,
} from '@uniconnect/shared';
import { HttpError } from '../lib/http-error.js';
import type { Deps, RegistrationResult, WaitlistResult } from '../types/domain.js';
import type { EmailNotifier } from './email-notifier.js';

/** US22 : un contenu masqué n'est plus visible que des administrateurs. */
const isAdmin = (viewer: CurrentUser | null) => viewer?.role === 'administrateur' && viewer.status === 'actif';

const notFound = () => new HttpError(404, 'Événement introuvable', 'NOT_FOUND');

/** US12 : refus d'inscription -> [code, message] de la réponse 409. */
const REGISTRATION_ERRORS: Record<Exclude<RegistrationResult, 'ok' | 'not_found'>, [string, string]> = {
  cancelled: ['EVENT_CANCELLED', 'Cet événement est annulé'],
  closed: ['REGISTRATION_CLOSED', 'La date limite d’inscription est passée'],
  full: ['EVENT_FULL', 'Cet événement est complet'],
  duplicate: ['ALREADY_REGISTERED', 'Vous êtes déjà inscrit à cet événement'],
};

/** US27 : refus d'entrée dans la liste d'attente -> [code, message] de la réponse 409. */
const WAITLIST_ERRORS: Record<Exclude<WaitlistResult, 'ok' | 'not_found'>, [string, string]> = {
  cancelled: ['EVENT_CANCELLED', 'Cet événement est annulé'],
  closed: ['REGISTRATION_CLOSED', 'La date limite d’inscription est passée'],
  not_full: ['EVENT_NOT_FULL', 'Il reste des places : inscrivez-vous directement'],
  registered: ['ALREADY_REGISTERED', 'Vous êtes déjà inscrit à cet événement'],
  duplicate: ['ALREADY_ON_WAITLIST', 'Vous êtes déjà dans la liste d’attente'],
};

/** US05 : agenda public ; US11 : gestion des événements d'un club ; US12 : inscriptions ; US27 : liste d'attente. */
export class EventService {
  constructor(
    private readonly deps: Pick<Deps, 'events' | 'members'>,
    private readonly emails?: Pick<EmailNotifier, 'eventPublished'>,
  ) {}

  /**
   * US05 : événements à venir visibles par `viewer` (null = visiteur non connecté), triés par date, paginés.
   * US29 : filtrés par club, catégorie et période.
   * US16 : les événements « membres » ne sont renvoyés qu'aux membres du club et aux administrateurs.
   */
  async listUpcoming(viewer: CurrentUser | null, query: AgendaQuery): Promise<AgendaPageDto> {
    const { page, club, category, from, to } = query;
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
      clubSlug: club,
      category,
      from: from && campusDayStart(from),
      before: to && campusDayStart(to, 1),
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

  /** US05 + US12 + US27 : détail d'un événement, et si `viewer` y est inscrit ou en liste d'attente. */
  async getDetail(eventId: string, viewer: CurrentUser | null): Promise<EventDetailDto> {
    const event = await this.getVisible(eventId, viewer);
    if (!viewer) return { event, isRegistered: false, waitlistPosition: null };
    const [isRegistered, waitlistPosition] = await Promise.all([
      this.deps.events.isRegistered(eventId, viewer.id),
      this.deps.events.waitlistPosition(eventId, viewer.id),
    ]);
    return { event, isRegistered, waitlistPosition };
  }

  /**
   * US12 : inscription d'un étudiant. Refusée si l'événement est complet, annulé,
   * si la date limite est passée ou si l'étudiant est déjà inscrit.
   */
  async register(eventId: string, student: CurrentUser): Promise<EventDetailDto> {
    await this.getVisible(eventId, student);
    const result = await this.deps.events.register(eventId, student.id);
    if (result === 'not_found') throw notFound();
    if (result !== 'ok') {
      const [code, message] = REGISTRATION_ERRORS[result];
      throw new HttpError(409, message, code);
    }
    return { event: await this.getVisible(eventId, student), isRegistered: true, waitlistPosition: null };
  }

  /** US12 : désinscription, possible jusqu'au début de l'événement. */
  async unregister(eventId: string, student: CurrentUser): Promise<EventDetailDto> {
    const event = await this.getVisible(eventId, student);
    if (Date.parse(event.startsAt) <= Date.now()) {
      throw new HttpError(409, 'L’événement a déjà commencé : la désinscription n’est plus possible', 'EVENT_STARTED');
    }
    if (!(await this.deps.events.unregister(eventId, student.id))) {
      throw new HttpError(409, 'Vous n’êtes pas inscrit à cet événement', 'NOT_REGISTERED');
    }
    // US27 : le premier en attente a pris la place libérée ; le détail renvoyé en tient compte.
    return this.getDetail(eventId, student);
  }

  /**
   * US27 : liste d'attente d'un événement complet. Refusée si l'événement a encore des places
   * (on s'inscrit directement), est annulé, fermé aux inscriptions, ou si l'étudiant est déjà inscrit ou en attente.
   */
  async joinWaitlist(eventId: string, student: CurrentUser): Promise<EventDetailDto> {
    await this.getVisible(eventId, student);
    const result = await this.deps.events.joinWaitlist(eventId, student.id);
    if (result === 'not_found') throw notFound();
    if (result !== 'ok') {
      const [code, message] = WAITLIST_ERRORS[result];
      throw new HttpError(409, message, code);
    }
    return this.getDetail(eventId, student);
  }

  /** US27 : quitter la liste d'attente. */
  async leaveWaitlist(eventId: string, student: CurrentUser): Promise<EventDetailDto> {
    await this.getVisible(eventId, student);
    if (!(await this.deps.events.leaveWaitlist(eventId, student.id))) {
      throw new HttpError(409, 'Vous n’êtes pas dans la liste d’attente de cet événement', 'NOT_ON_WAITLIST');
    }
    return this.getDetail(eventId, student);
  }

  /** Tous les événements du club, annulés compris (espace « Gérer mon club »), du plus proche au plus lointain. */
  listByClub(clubId: string, viewer: CurrentUser): Promise<EventDto[]> {
    return this.deps.events.listByClub(clubId, { includeHidden: isAdmin(viewer) });
  }

  async create(clubId: string, input: EventInput): Promise<EventDto> {
    const event = await this.deps.events.create(clubId, input);
    // US25 : les membres du club sont prévenus par e-mail.
    await this.emails?.eventPublished(event);
    return event;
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
    const previousCapacity = current.capacity;
    const updated = await this.deps.events.update(clubId, eventId, input);
    if (updated === 'not_found') throw notFound();
    if (input.capacity > previousCapacity) {
      // US27 : les places ajoutées vont d'abord aux étudiants en attente.
      await this.deps.events.promoteWaitlist(eventId);
      return (await this.deps.events.find(clubId, eventId, { includeHidden: isAdmin(actor) })) ?? updated;
    }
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
