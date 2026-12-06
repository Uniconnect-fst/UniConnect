import type { AdminStatsDto } from '@uniconnect/shared';
import type { Deps } from '../types/domain.js';

/** US23 : tableau de bord de l'administration (chiffres clés de la plateforme). */
export class DashboardService {
  constructor(private readonly deps: Pick<Deps, 'stats'>) {}

  get(): Promise<AdminStatsDto> {
    return this.deps.stats.counts();
  }
}