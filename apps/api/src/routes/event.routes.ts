import { Router } from 'express';
import { eventController } from '../controllers/event.controller.js';
import { optionalUser } from '../middleware/auth.middleware.js';
import type { Services } from '../services/index.js';

/** US05 : agenda et détail d'un événement, tels que les voit l'utilisateur, connecté ou non. */
export function eventRoutes(services: Services): Router {
  const router = Router();
  const events = eventController(services);

  router.get('/events', optionalUser(services.users), events.listUpcoming);
  router.get('/events/:eventId', optionalUser(services.users), events.getOne);

  return router;
}
