import type { ReportDto, ReportInput } from '@uniconnect/shared';
import { HttpError } from '../lib/http-error.js';
import type { Deps } from '../types/domain.js';

/** US21 : signalement d'une annonce, d'un événement ou d'un club. */
export class ReportService {
  constructor(private readonly deps: Pick<Deps, 'reports'>) {}

  async create(reporterId: string, input: ReportInput): Promise<ReportDto> {
    if (!(await this.deps.reports.targetExists(input.targetType, input.targetId))) {
      throw new HttpError(404, 'Contenu introuvable', 'NOT_FOUND');
    }
    const report = await this.deps.reports.create(reporterId, input);
    if (report === 'duplicate') {
      throw new HttpError(409, 'Vous avez déjà signalé ce contenu', 'ALREADY_REPORTED');
    }
    return report;
  }
}
