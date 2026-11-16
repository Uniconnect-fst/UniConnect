import type { CurrentUser, EventRegistrationsDto } from '@uniconnect/shared';
import { HttpError } from '../lib/http-error.js';
import type { Deps } from '../types/domain.js';

/** US14 : liste des inscrits d'un événement, pour les responsables du club organisateur. */
export class RegistrationService {
  constructor(private readonly deps: Pick<Deps, 'events' | 'registrations'>) {}

  /** 404 si l'événement n'appartient pas à ce club, ou s'il est masqué (sauf pour un administrateur, US22). */
  async listForEvent(clubId: string, eventId: string, actor: CurrentUser): Promise<EventRegistrationsDto> {
    const isAdmin = actor.role === 'administrateur' && actor.status === 'actif';
    const event = await this.deps.events.find(clubId, eventId, { includeHidden: isAdmin });
    if (!event) throw new HttpError(404, 'Événement introuvable', 'NOT_FOUND');
    const registrations = await this.deps.registrations.listByEvent(eventId);
    // Le total suit la liste renvoyée, pour que « n / capacité » corresponde toujours aux noms affichés.
    return { event: { ...event, registeredCount: registrations.length }, registrations };
  }
}
