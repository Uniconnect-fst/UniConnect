import { reportInputSchema } from '@uniconnect/shared';
import type { RequestHandler } from 'express';
import type { Services } from '../services/index.js';

/** US21 : signalement d'un contenu par un utilisateur connecté. */
export function reportController({ reports }: Pick<Services, 'reports'>) {
  const create: RequestHandler = async (req, res) => {
    const input = reportInputSchema.parse(req.body);
    res.status(201).json({ report: await reports.create(req.user!.id, input) });
  };

  return { create };
}
