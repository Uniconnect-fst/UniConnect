import type { AdminStatsDto } from '@uniconnect/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { StatsRepository } from '../types/domain.js';

/** US23 : chiffres clés, comptés par la base (aucune ligne n'est rapatriée). */
export class SupabaseStatsRepository implements StatsRepository {
  constructor(private readonly db: SupabaseClient) {}

  async counts(): Promise<AdminStatsDto> {
    const now = new Date().toISOString();
    const head = { count: 'exact', head: true } as const;
    const [users, clubs, events, reports] = await Promise.all([
      this.db.from('users').select('id', head),
      this.db.from('clubs').select('id', head).eq('is_active', true),
      // Même règle que l'agenda : seuls comptent les événements des clubs actifs.
      this.db
        .from('events')
        .select('id, clubs!inner(is_active)', head)
        .eq('clubs.is_active', true)
        .eq('status', 'planifie')
        .eq('is_hidden', false)
        .gt('starts_at', now),
      this.db.from('reports').select('id', head).eq('status', 'ouvert'),
    ]);
    for (const result of [users, clubs, events, reports]) {
      if (result.error) throw result.error;
    }
    return {
      users: users.count ?? 0,
      activeClubs: clubs.count ?? 0,
      upcomingEvents: events.count ?? 0,
      openReports: reports.count ?? 0,
    };
  }
}
