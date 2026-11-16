import type { RequestHandler } from 'express';
import { clubIdOf, uuidParam } from '../lib/params.js';
import type { Services } from '../services/index.js';

/** US14 : inscrits d'un événement (espace « Gérer mon club »). */
export function registrationController({ registrations }: Pick<Services, 'registrations'>) {
  const list: RequestHandler = async (req, res) => {
    const { clubId } = clubIdOf(req);
    const eventId = uuidParam(req, 'eventId', 'Événement invalide');
    res.json(await registrations.listForEvent(clubId, eventId, req.user!));
  };

  return { list };
}
