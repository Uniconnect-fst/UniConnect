import type {
  ReportDecision,
  ReportDecisionResultDto,
  ReportDto,
  ReportInput,
  ReportQueueItemDto,
} from '@uniconnect/shared';
import { HttpError } from '../lib/http-error.js';
import type { Deps } from '../types/domain.js';

/** US21 : signalement d'une annonce, d'un événement ou d'un club ; US22 : traitement par l'administration. */
export class ReportService {
  constructor(private readonly deps: Pick<Deps, 'reports' | 'users'>) {}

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

  /** US22 : file des signalements ouverts, du plus ancien au plus récent. */
  listOpen(): Promise<ReportQueueItemDto[]> {
    return this.deps.reports.listOpen();
  }

  /**
   * US22 : applique la décision de l'administrateur `adminId`.
   * - « masquer » : le contenu n'est plus visible que des administrateurs ;
   * - « ignorer » : le signalement est rejeté, le contenu reste en ligne ;
   * - « suspendre » : l'auteur est suspendu et son contenu masqué.
   * La décision porte sur le contenu : tous ses signalements ouverts sont clos, avec l'auteur et la date.
   */
  async decide(reportId: string, decision: ReportDecision, adminId: string): Promise<ReportDecisionResultDto> {
    const report = await this.deps.reports.find(reportId);
    if (!report) throw new HttpError(404, 'Signalement introuvable', 'NOT_FOUND');
    if (report.status !== 'ouvert') {
      throw new HttpError(409, 'Ce signalement a déjà été traité', 'ALREADY_HANDLED');
    }
    const { target } = report;

    if (decision === 'suspendre') {
      const author = target.author ? await this.deps.users.findById(target.author.id) : null;
      if (!author) {
        throw new HttpError(409, "Ce contenu n'a pas d'auteur à suspendre", 'NO_AUTHOR');
      }
      if (author.role === 'administrateur') {
        throw new HttpError(409, 'Un administrateur ne peut pas être suspendu', 'CANNOT_SUSPEND_ADMIN');
      }
      await this.deps.users.setStatus(author.id, 'suspendu');
    }
    if (decision !== 'ignorer' && target.title !== null && !target.isHidden) {
      await this.deps.reports.hideTarget(target.type, target.id);
    }

    const status = decision === 'ignorer' ? 'rejete' : 'traite';
    const closedReportIds = await this.deps.reports.closeOpenFor(target.type, target.id, status, adminId);
    return { decision, status, closedReportIds };
  }
}
