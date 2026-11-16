import { decideMembershipSchema } from '@uniconnect/shared';
import type { RequestHandler } from 'express';
import { clubIdOf, uuidParam } from '../lib/params.js';
import type { Services } from '../services/index.js';

/** US08 : demandes d'adhésion d'un club (espace « Gérer mon club »). */
export function membershipController({ memberships }: Pick<Services, 'memberships'>) {
  const listPending: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    res.json({ requests: await memberships.listPending(clubId) });
  };

  const decide: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    const requestId = uuidParam(req, 'requestId', 'Demande invalide');
    const { decision } = decideMembershipSchema.parse(req.body);
    res.json({ request: await memberships.decide(clubId, requestId, decision, req.user!.id) });
  };

  return { listPending, decide };
}
