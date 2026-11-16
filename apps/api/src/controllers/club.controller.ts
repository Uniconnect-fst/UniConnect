import type { RequestHandler } from 'express';
import type { Services } from '../services/index.js';

export function clubController({ clubs }: Pick<Services, 'clubs'>) {
  /** Clubs gérés par l'utilisateur courant (sélecteur de « Gérer mon club »). */
  const listManaged: RequestHandler = async (req, res) => {
    res.json({ clubs: await clubs.listManagedBy(req.user!) });
  };

  return { listManaged };
}
