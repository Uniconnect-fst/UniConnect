import type { RequestHandler } from 'express';

/** US01 : profil de l'utilisateur connecté. */
export const getMe: RequestHandler = (req, res) => {
  res.json({ user: req.user });
};
