import type { CurrentUser, NotificationDto } from '@uniconnect/shared';
import type { Deps } from '../types/domain.js';

const WINDOW_DAYS = 30;
const LIMIT = 30;

/**
 * US25 : notifications dans l'application, calculées à partir des données existantes :
 * - la décision sur une demande d'adhésion (acceptée ou refusée) et la désignation comme responsable ;
 * - les nouveaux événements des clubs dont l'utilisateur est membre.
 * Le compteur de non lues est géré par l'écran (date de dernière consultation).
 */
export class NotificationService {
  constructor(private readonly deps: Pick<Deps, 'directory' | 'events'>) {}

  async list(user: CurrentUser): Promise<NotificationDto[]> {
    const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString();
    const memberships = (await this.deps.directory.listMembershipsOf(user.id)).filter((m) => m.club.isActive);

    const items: NotificationDto[] = [];
    for (const m of memberships) {
      if (!m.decidedAt || m.decidedAt < since) continue;
      const link = `/clubs/${m.club.slug}`;
      if (m.status === 'accepte' && m.role === 'responsable') {
        items.push({
          id: `membership-${m.id}`,
          kind: 'responsable_designated',
          title: `Vous êtes responsable de « ${m.club.name} »`,
          body: 'Vous pouvez gérer ses demandes, ses annonces et ses événements.',
          createdAt: m.decidedAt,
          link: '/gerer-mon-club',
        });
      } else if (m.status === 'accepte') {
        items.push({
          id: `membership-${m.id}`,
          kind: 'membership_accepted',
          title: `Demande acceptée : « ${m.club.name} »`,
          body: 'Vous êtes maintenant membre du club.',
          createdAt: m.decidedAt,
          link,
        });
      } else if (m.status === 'refuse') {
        items.push({
          id: `membership-${m.id}`,
          kind: 'membership_refused',
          title: `Demande refusée : « ${m.club.name} »`,
          body: 'Vous pouvez envoyer une nouvelle demande depuis la page du club.',
          createdAt: m.decidedAt,
          link,
        });
      }
    }

    // Événements des clubs dont on est simple membre (un responsable connaît déjà les siens).
    const memberOf = memberships.filter((m) => m.status === 'accepte' && m.role === 'membre');
    const clubName = new Map(memberOf.map((m) => [m.clubId, m.club.name]));
    for (const event of await this.deps.events.listRecentForClubs([...clubName.keys()], since)) {
      items.push({
        id: `event-${event.id}`,
        kind: 'event_published',
        title: `Nouvel événement : ${event.title}`,
        body: `${clubName.get(event.clubId) ?? 'Un de vos clubs'} · ${event.location}`,
        createdAt: event.createdAt,
        link: `/evenements/${event.id}`,
      });
    }

    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, LIMIT);
  }
}
