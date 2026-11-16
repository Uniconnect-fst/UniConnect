import type { RequestHandler } from 'express';
import { clubIdOf, uuidParam } from '../lib/params.js';
import type { Services } from '../services/index.js';

const memberIdOf = (req: Parameters<RequestHandler>[0]) => uuidParam(req, 'memberId', 'Membre invalide');

/** US09 : membres d'un club (espace « Gérer mon club »). */
export function memberController({ members }: Pick<Services, 'members'>) {
  const list: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    res.json({ members: await members.listByClub(clubId) });
  };

  const promote: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    res.json({ member: await members.promote(clubId, memberIdOf(req)) });
  };

  const remove: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    await members.remove(clubId, memberIdOf(req), req.user!.id);
    res.status(204).end();
  };

  return { list, promote, remove };
}
