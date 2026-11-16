import { decideReportSchema, reportInputSchema } from '@uniconnect/shared';
import type { RequestHandler } from 'express';
import { uuidParam } from '../lib/params.js';
import type { Services } from '../services/index.js';

/** US21 : signalement d'un contenu ; US22 : traitement par l'administration. */
export function reportController({ reports }: Pick<Services, 'reports'>) {
  const create: RequestHandler = async (req, res) => {
    const input = reportInputSchema.parse(req.body);
    res.status(201).json({ report: await reports.create(req.user!.id, input) });
  };

  /** US22 : file des signalements ouverts. */
  const listOpen: RequestHandler = async (_req, res) => {
    res.json({ reports: await reports.listOpen() });
  };

  /** US22 : décision de l'administrateur (masquer, ignorer, suspendre l'auteur). */
  const decide: RequestHandler = async (req, res) => {
    const reportId = uuidParam(req, 'reportId', 'Signalement invalide');
    const { decision } = decideReportSchema.parse(req.body);
    res.json(await reports.decide(reportId, decision, req.user!.id));
  };

  return { create, listOpen, decide };
}
