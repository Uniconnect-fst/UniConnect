import { profileInputSchema } from '@uniconnect/shared';
import type { RequestHandler } from 'express';
import type { Services } from '../services/index.js';

/** US24 : profil de l'étudiant connecté. */
export function profileController({ profiles }: Pick<Services, 'profiles'>) {
  const get: RequestHandler = async (req, res) => {
    res.json({ profile: await profiles.get(req.user!.id) });
  };

  const update: RequestHandler = async (req, res) => {
    const input = profileInputSchema.parse(req.body);
    res.json({ profile: await profiles.update(req.user!.id, input) });
  };

  return { get, update };
}
