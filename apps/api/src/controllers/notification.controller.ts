import type { RequestHandler } from 'express';
import type { Services } from '../services/index.js';

/** US25 : notifications de l'utilisateur connecté. */
export function notificationController({ notifications }: Pick<Services, 'notifications'>) {
  const list: RequestHandler = async (req, res) => {
    res.json({ notifications: await notifications.list(req.user!) });
  };
  return { list };
}
