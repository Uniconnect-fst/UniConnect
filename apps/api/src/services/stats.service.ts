import { CAMPUS_TIMEZONE, type ClubStatsDto, type EventFillDto, type MemberGrowthPoint } from '@uniconnect/shared';
import type { Deps } from '../types/domain.js';

const GROWTH_MONTHS = 6;
const TOP_EVENTS = 10;

const monthFormat = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone: CAMPUS_TIMEZONE });

/** « 2026-11 » : mois d'un instant, à l'heure du campus. */
export function monthKey(iso: string | number | Date): string {
  const parts = monthFormat.formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get('year')}-${get('month')}`;
}

/** Les `count` derniers mois se terminant au mois de `now`, du plus ancien au plus récent. */
export function lastMonths(now: Date, count: number): string[] {
  const [year, month] = monthKey(now).split('-').map(Number) as [number, number];
  return Array.from({ length: count }, (_, i) => {
    const offset = count - 1 - i;
    const d = new Date(Date.UTC(year, month - 1 - offset, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}

/** Évolution des membres actuels, selon leur date d'arrivée dans le club. */
export function memberGrowth(joinedAt: readonly string[], now: Date): MemberGrowthPoint[] {
  const months = lastMonths(now, GROWTH_MONTHS);
  const keys = joinedAt.map((iso) => monthKey(iso));
  // Les mois sont des chaînes « AAAA-MM » : l'ordre alphabétique est l'ordre chronologique.
  return months.map((month) => ({
    month,
    newMembers: keys.filter((k) => k === month).length,
    totalMembers: keys.filter((k) => k <= month).length,
  }));
}

/** Pourcentage entier de places prises, plafonné à 100. */
export const fillRate = (registered: number, capacity: number): number =>
  capacity > 0 ? Math.min(100, Math.round((registered / capacity) * 100)) : 0;

/** US28 : statistiques d'un club (évolution des membres, taux de remplissage des événements). */
export class StatsService {
  constructor(private readonly deps: Pick<Deps, 'members' | 'memberships' | 'posts' | 'events'>) {}

  /** Limitées au club demandé : l'accès (responsable de ce club ou administrateur) est vérifié par la route. */
  async forClub(clubId: string, now = new Date()): Promise<ClubStatsDto> {
    const [members, pending, posts, allEvents] = await Promise.all([
      this.deps.members.listByClub(clubId),
      this.deps.memberships.listPending(clubId),
      this.deps.posts.listByClub(clubId),
      this.deps.events.listByClub(clubId),
    ]);
    // Un événement annulé n'a pas de taux de remplissage significatif.
    const events = allEvents.filter((e) => e.status !== 'annule');
    const fills: EventFillDto[] = events
      .map((e) => ({
        id: e.id,
        title: e.title,
        startsAt: e.startsAt,
        capacity: e.capacity,
        registeredCount: e.registeredCount,
        fillRate: fillRate(e.registeredCount, e.capacity),
      }))
      .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));

    return {
      memberCount: members.length,
      pendingRequests: pending.length,
      postCount: posts.length,
      upcomingEventCount: events.filter((e) => Date.parse(e.startsAt) > now.getTime()).length,
      eventCount: events.length,
      totalRegistrations: events.reduce((sum, e) => sum + e.registeredCount, 0),
      averageFillRate:
        fills.length > 0 ? Math.round(fills.reduce((sum, e) => sum + e.fillRate, 0) / fills.length) : null,
      memberGrowth: memberGrowth(
        members.map((m) => m.joinedAt),
        now,
      ),
      events: fills.slice(0, TOP_EVENTS),
    };
  }
}
