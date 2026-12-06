import type { RequestHandler } from 'express';
import { clubIdOf } from '../lib/params.js';
import type { Services } from '../services/index.js';

/** US28 : statistiques d'un club (espace « Gérer mon club »). */
export function statsController({ stats }: Pick<Services, 'stats'>) {
  const get: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    res.json({ stats: await stats.forClub(clubId) });
  };

  return { get };
}
