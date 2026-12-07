import { clubImageKindSchema, clubProfileSchema } from '@uniconnect/shared';
import type { RequestHandler } from 'express';
import { clubIdOf } from '../lib/params.js';
import type { Services } from '../services/index.js';

/** US15 : profil du club, modifié par ses responsables. */
export function clubProfileController({ clubProfiles }: Pick<Services, 'clubProfiles'>) {
  const get: RequestHandler = async (req, res) => {
    res.json({ club: await clubProfiles.get(clubIdOf(req).clubId) });
  };

  const update: RequestHandler = async (req, res) => {
    const input = clubProfileSchema.parse(req.body);
    res.json({ club: await clubProfiles.update(clubIdOf(req).clubId, input) });
  };

  const setImage: RequestHandler = async (req, res) => {
    const kind = clubImageKindSchema.parse(req.params['kind']);
    res.json({ club: await clubProfiles.setImage(clubIdOf(req).clubId, kind, req.body) });
  };

  const removeImage: RequestHandler = async (req, res) => {
    const kind = clubImageKindSchema.parse(req.params['kind']);
    res.json({ club: await clubProfiles.removeImage(clubIdOf(req).clubId, kind) });
  };

  return { get, update, setImage, removeImage };
}
